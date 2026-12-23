-- Trenton Forward Atlas: restricted sale parties + public layers
-- For the production Supabase database. Review with counsel before granting restricted access to anyone outside Trenton Forward.
-- Apply through a Lovable migration (do not run by hand in production without review).

-- ============ 1. Access levels ============
-- public:     anyone (sale date, price, market-sale flag, party TYPE such as "business buyer")
-- member:     signed-in members (adds business/agency names on deeds)
-- restricted: individually granted, with a stated purpose and expiry (adds individual names). Every read is logged.
create table if not exists public.access_grants (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  level       text not null check (level in ('restricted')),
  purpose     text not null,                 -- why access was granted (e.g. "title research for TF acquisitions")
  granted_by  uuid not null references auth.users(id),
  granted_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '1 year',
  revoked_at  timestamptz
);
alter table public.access_grants enable row level security;
create policy "admins manage grants" on public.access_grants for all
  using (exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'))
  with check (exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'));
create policy "users see own grant" on public.access_grants for select using (user_id = auth.uid());

create or replace function public.has_restricted_access() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.access_grants g
                 where g.user_id = auth.uid() and g.revoked_at is null and g.expires_at > now());
$$;

-- ============ 2. Sales (public facts) ============
create table if not exists public.property_sales (
  id            bigserial primary key,
  property_id   text not null,               -- Atlas id, e.g. NJP-1111370713
  deed_date     date,
  price         numeric,
  usable        boolean,                     -- State counted it as a market sale (SR1A U/N)
  nonusable_code text,
  property_class text,
  seller_type   char(1) check (seller_type in ('B','G','I','E')),   -- business, government, individual, estate/trust/sheriff
  buyer_type    char(1) check (buyer_type in ('B','G','I','E')),
  source        text not null default 'NJ Division of Taxation SR1A',
  source_file   text,
  loaded_at     timestamptz not null default now(),
  unique (property_id, deed_date, price)
);
alter table public.property_sales enable row level security;
create policy "sales are public" on public.property_sales for select using (true);

-- ============ 3. Sale parties (names) — restricted ============
create table if not exists public.sale_parties (
  sale_id      bigint not null references public.property_sales(id) on delete cascade,
  role         text not null check (role in ('seller','buyer')),
  party_type   char(1) not null check (party_type in ('B','G','I','E')),
  name         text not null,
  suppressed   boolean not null default false,   -- set when a removal request is honored (Daniel's Law or other)
  primary key (sale_id, role)
);
alter table public.sale_parties enable row level security;
-- members see business and government names only; never individuals; never suppressed rows
create policy "members see business names" on public.sale_parties for select
  using (not suppressed and party_type in ('B','G') and exists (select 1 from public.user_roles r where r.user_id = auth.uid()));
-- restricted users see all non-suppressed names
create policy "restricted see all names" on public.sale_parties for select
  using (not suppressed and public.has_restricted_access());
-- No mailing addresses are stored anywhere. Do not add an address column.

-- Reads of individual names go through this function so each one is logged.
create table if not exists public.restricted_view_log (
  id bigserial primary key, user_id uuid not null, property_id text not null, viewed_at timestamptz not null default now(), purpose text
);
alter table public.restricted_view_log enable row level security;
create policy "admins read log" on public.restricted_view_log for select
  using (exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'));

create or replace function public.sale_parties_for(p_property_id text)
returns table (deed_date date, price numeric, role text, party_type char(1), name text)
language plpgsql security definer set search_path = public as $$
begin
  if public.has_restricted_access() then
    insert into public.restricted_view_log(user_id, property_id, purpose)
      select auth.uid(), p_property_id, g.purpose from public.access_grants g where g.user_id = auth.uid();
    return query select s.deed_date, s.price, p.role, p.party_type, p.name
      from public.property_sales s join public.sale_parties p on p.sale_id = s.id
      where s.property_id = p_property_id and not p.suppressed order by s.deed_date desc;
  elsif exists (select 1 from public.user_roles r where r.user_id = auth.uid()) then
    return query select s.deed_date, s.price, p.role, p.party_type, p.name
      from public.property_sales s join public.sale_parties p on p.sale_id = s.id
      where s.property_id = p_property_id and not p.suppressed and p.party_type in ('B','G') order by s.deed_date desc;
  end if;
end $$;

-- ============ 4. Removal requests (Daniel's Law and others) ============
create table if not exists public.removal_requests (
  id bigserial primary key,
  received_at timestamptz not null default now(),
  requester_contact text not null,            -- how to reply; kept only as long as needed to respond
  property_id text, name_as_listed text,
  basis text not null default 'daniels_law' check (basis in ('daniels_law','other')),
  status text not null default 'received' check (status in ('received','verified','honored','declined')),
  honored_at timestamptz,
  notes text
);
alter table public.removal_requests enable row level security;
create policy "admins handle removals" on public.removal_requests for all
  using (exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'))
  with check (exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'));
-- Honoring a request: update sale_parties set suppressed = true where name matches; also suppress any home-address display.
-- Target: honor within 10 business days of receipt (confirm the deadline with counsel).

-- ============ 5. Public layers (one row per property) ============
create table if not exists public.property_layers (
  property_id     text primary key,
  zoning          text,           -- 2023 LDO district (MAP_CLASS)
  redevelopment_area text, redevelopment_land_use text,
  oz_current      text,           -- 2010 tract GEOID if in a current Qualified Opportunity Zone
  oz2_nominated   boolean,        -- in a 2026 nominated OZ 2.0 tract
  census_tract    text,           -- 2020 GEOID
  kcs_on_site     jsonb,          -- NJDEP known contaminated sites within ~40 m (ids, status, remedial level)
  kcs_nearby      int,            -- count within 250 m
  permit_count    int, permits_recent jsonb,
  historic        jsonb,          -- NJ HPO designations
  updated_at      timestamptz not null default now()
);
alter table public.property_layers enable row level security;
create policy "layers are public" on public.property_layers for select using (true);

create table if not exists public.tract_demographics (
  geoid text primary key, acs_vintage text, name text, pop numeric, income numeric, age numeric, rent numeric, value numeric,
  owner_pct numeric, vacant_pct numeric, poverty_pct numeric, unemp_pct numeric, updated_at timestamptz not null default now()
);
alter table public.tract_demographics enable row level security;
create policy "demographics are public" on public.tract_demographics for select using (true);

-- ============ 6. Code violations (ready for when the City shares them) ============
-- The City of Trenton does not publish violations. If obtained by OPRA or data-sharing agreement, load here.
create table if not exists public.code_violations (
  id bigserial primary key, property_id text not null, case_number text, opened date, closed date,
  category text, description text, status text, source text not null, loaded_at timestamptz not null default now()
);
alter table public.code_violations enable row level security;
create policy "violations visible to members" on public.code_violations for select
  using (exists (select 1 from public.user_roles r where r.user_id = auth.uid()));
