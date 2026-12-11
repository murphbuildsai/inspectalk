-- 0007: inspection templates and real properties (D-072). Run after 0006. Safe to re-run.
--
-- * Inspections made from a template carry their property and rooms inside `state`, so property_id is
--   null for them (it stays 'prop-westbrook' for the demo and for older inspections).
-- * Members' own templates. A template belongs to a person now; `org_id` is reserved for company
--   workspaces later (no companies table yet, so no foreign key).
-- * Reopening an earlier inspection makes it the current one.

alter table public.inspections alter column property_id drop not null;

create table if not exists public.inspection_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete cascade,
  org_id uuid,
  name text not null check (char_length(name) between 1 and 60),
  type text not null default 'custom' check (type in ('move_in', 'move_out', 'annual', 'home_inspection', 'custom')),
  description text not null default '' check (char_length(description) <= 200),
  rooms jsonb not null check (jsonb_typeof(rooms) = 'array' and jsonb_array_length(rooms) between 1 and 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inspection_templates_has_owner check (owner_id is not null or org_id is not null)
);
create index if not exists inspection_templates_owner_idx on public.inspection_templates (owner_id, updated_at desc);
alter table public.inspection_templates enable row level security;

-- A person manages only their own templates. (Company templates will get their own policies.)
drop policy if exists "templates: read own" on public.inspection_templates;
create policy "templates: read own" on public.inspection_templates
  for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "templates: insert own" on public.inspection_templates;
create policy "templates: insert own" on public.inspection_templates
  for insert to authenticated with check (owner_id = (select auth.uid()) and org_id is null);
drop policy if exists "templates: update own" on public.inspection_templates;
create policy "templates: update own" on public.inspection_templates
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and org_id is null);
drop policy if exists "templates: delete own" on public.inspection_templates;
create policy "templates: delete own" on public.inspection_templates
  for delete to authenticated using (owner_id = (select auth.uid()));

-- Make one of the caller's own inspections the current one (the app shows the most recently updated).
create or replace function public.open_inspection(p_inspection_id uuid)
returns boolean
language sql security definer set search_path = '' as $$
  with touched as (
    update public.inspections set updated_at = now()
     where id = p_inspection_id and owner_id = auth.uid()
    returning 1
  )
  select exists (select 1 from touched);
$$;
revoke all on function public.open_inspection(uuid) from public, anon;
grant execute on function public.open_inspection(uuid) to authenticated;
