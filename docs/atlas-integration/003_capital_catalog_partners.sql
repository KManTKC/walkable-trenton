-- Capital and incentives: extends Atlas's existing capital_providers / capital_programs (migration 0032) for
-- tags, live federal listings and partner-submitted programs. Approved programs stay readable to members as today.

alter table public.capital_programs
  add column if not exists source text not null default 'atlas' check (source in ('atlas','curated','state','grants_gov','partner')),
  add column if not exists level text check (level in ('federal','state','county','city','lender','foundation','partner')),
  add column if not exists uses text[] default '{}',          -- real_estate, construction, housing, environmental, energy, workforce, operations, equipment, startup, historic, food, arts, planning, community
  add column if not exists applicant_types text[] default '{}',  -- small_business, business, nonprofit, developer, property_owner, local_government, startup, investor
  add column if not exists certifications text[] default '{}',   -- minority-owned, woman-owned, veteran-owned ...
  add column if not exists geo text check (geo in ('trenton','county','statewide','regional','national')),
  add column if not exists property_match text[] default '{}',   -- uez, historic, contaminated, oz: drives "Capital that may fit" on property profiles
  add column if not exists deadline_date date,
  add column if not exists external_id text,                     -- e.g. Grants.gov opportunity id
  add column if not exists submitted_by_org uuid,                -- partner programs: the verified organization
  add column if not exists submitted_by uuid references auth.users(id),
  add column if not exists review_status text not null default 'approved' check (review_status in ('pending','approved','changes_requested','rejected','withdrawn'));
create unique index if not exists capital_programs_external_idx on public.capital_programs(source, external_id) where external_id is not null;

-- Partners (members of a verified organization) submit programs; they see their own while pending.
create policy capital_programs_partner_insert on public.capital_programs for insert to authenticated
  with check (source = 'partner' and submitted_by = auth.uid() and review_status = 'pending' and approved = false);
create policy capital_programs_partner_read on public.capital_programs for select to authenticated
  using (submitted_by = auth.uid());
create policy capital_programs_partner_update on public.capital_programs for update to authenticated
  using (submitted_by = auth.uid() and review_status in ('pending','changes_requested'))
  with check (submitted_by = auth.uid() and review_status in ('pending','withdrawn') and approved = false);
-- Trenton Forward reviewers approve with the existing atlas_update_capital_program() (history is kept in capital_program_history).
