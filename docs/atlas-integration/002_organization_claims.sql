-- My organization: claim an existing organization or add a new one. Nothing is public until Trenton Forward verifies it.
-- Business information only: no home addresses or personal details of private individuals (Daniel's Law).

create table if not exists public.organization_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id),   -- set when claiming an organization already in Atlas; null = new
  name text not null,
  org_type text not null,
  website text,
  description text,
  capabilities text[] default '{}',
  no_trenton_location boolean not null default false,
  based_in text,                                              -- city, state when there is no Trenton location
  claimant_role text not null,
  claimant_work_email text,                                   -- used for verification only; never shown to members
  authorized_attestation boolean not null default false,
  status text not null default 'pending' check (status in ('pending','verified','rejected','withdrawn')),
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  verification_method text check (verification_method in ('email_domain','website','document','other')),
  created_at timestamptz not null default now()
);

create table if not exists public.organization_locations (
  claim_id uuid not null references public.organization_claims(id) on delete cascade,
  property_id text not null,                                  -- Atlas property id (NJP-...)
  primary key (claim_id, property_id)
);

alter table public.organization_claims enable row level security;
alter table public.organization_locations enable row level security;

-- Claimants see and edit their own claims while pending; Trenton Forward staff (has_restricted_access) review all.
create policy claims_owner_read on public.organization_claims for select using (user_id = auth.uid() or public.has_restricted_access());
create policy claims_owner_insert on public.organization_claims for insert with check (user_id = auth.uid() and status = 'pending');
create policy claims_owner_update on public.organization_claims for update using (user_id = auth.uid() and status = 'pending') with check (user_id = auth.uid() and status in ('pending','withdrawn'));
create policy claims_staff_update on public.organization_claims for update using (public.has_restricted_access());
create policy locs_owner on public.organization_locations for all using (exists (select 1 from public.organization_claims c where c.id = claim_id and (c.user_id = auth.uid() or public.has_restricted_access())));

-- Members see only verified organizations, without the claimant's email:
create or replace view public.verified_organizations as
  select c.id, coalesce(c.organization_id, c.id) as organization_id, c.name, c.org_type, c.website, c.description, c.capabilities, c.no_trenton_location, c.based_in
  from public.organization_claims c where c.status = 'verified';
