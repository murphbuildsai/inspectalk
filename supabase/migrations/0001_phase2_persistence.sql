-- SiteScribe Phase 2 — persistence, identity, spend limits, realtime.
-- Run once in the Supabase SQL editor (Dashboard → SQL → New query → paste → Run).
-- Idempotent where practical so it can be re-run safely during development.

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 60),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Create a profile row automatically for every new auth user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Properties (fictional demo properties only during development)
-- ---------------------------------------------------------------------------
create table if not exists public.properties (
  id text primary key,
  name text not null,
  is_fictional boolean not null default true
);
alter table public.properties enable row level security;
drop policy if exists "properties: read" on public.properties;
create policy "properties: read" on public.properties for select to authenticated using (true);

insert into public.properties (id, name, is_fictional)
values ('prop-westbrook', 'Westbrook Residence', true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Inspections — aggregate state (JSONB) + version for optimistic concurrency (D-024)
-- ---------------------------------------------------------------------------
create table if not exists public.inspections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  property_id text not null references public.properties (id),
  status text not null check (status in ('not_started', 'in_progress', 'ready_for_review', 'approved')),
  version integer not null check (version >= 0),
  state jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists inspections_owner_updated_idx on public.inspections (owner_id, updated_at desc);
alter table public.inspections enable row level security;

drop policy if exists "inspections: read own" on public.inspections;
create policy "inspections: read own" on public.inspections
  for select to authenticated using (owner_id = (select auth.uid()));

drop policy if exists "inspections: insert own" on public.inspections;
create policy "inspections: insert own" on public.inspections
  for insert to authenticated with check (owner_id = (select auth.uid()));
-- No direct UPDATE/DELETE policies: changes go through apply_inspection_change().

-- ---------------------------------------------------------------------------
-- Audit events — append-only
-- ---------------------------------------------------------------------------
create table if not exists public.audit_events (
  id bigint generated always as identity primary key,
  inspection_id uuid not null references public.inspections (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  event jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists audit_events_inspection_idx on public.audit_events (inspection_id, id);
alter table public.audit_events enable row level security;
drop policy if exists "audit_events: read own" on public.audit_events;
create policy "audit_events: read own" on public.audit_events
  for select to authenticated using (owner_id = (select auth.uid()));

-- Atomically apply one engine result: compare-and-swap on version + append audit events.
-- Returns the new row, or no row when the expected version is stale (caller reports a conflict).
create or replace function public.apply_inspection_change(
  p_inspection_id uuid,
  p_expected_version integer,
  p_state jsonb,
  p_status text,
  p_events jsonb
) returns setof public.inspections
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_row public.inspections;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if (p_state ->> 'version')::integer <> p_expected_version + 1 then
    raise exception 'state version must be expected_version + 1' using errcode = '22023';
  end if;

  update public.inspections
     set state = p_state,
         status = p_status,
         version = p_expected_version + 1,
         updated_at = now()
   where id = p_inspection_id
     and owner_id = v_uid
     and version = p_expected_version
  returning * into v_row;

  if not found then
    return; -- stale version or not the owner: no row
  end if;

  insert into public.audit_events (inspection_id, owner_id, event)
  select p_inspection_id, v_uid, e from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) as e;

  return next v_row;
end;
$$;
revoke all on function public.apply_inspection_change(uuid, integer, jsonb, text, jsonb) from public, anon;
grant execute on function public.apply_inspection_change(uuid, integer, jsonb, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Session usage — durable per-user spend limits (replaces the in-memory guard)
-- ---------------------------------------------------------------------------
create table if not exists public.session_usage (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  connection_id text,
  created_at timestamptz not null default now()
);
create index if not exists session_usage_owner_created_idx on public.session_usage (owner_id, created_at desc);
alter table public.session_usage enable row level security;
drop policy if exists "session_usage: read own" on public.session_usage;
create policy "session_usage: read own" on public.session_usage
  for select to authenticated using (owner_id = (select auth.uid()));
-- No INSERT/UPDATE/DELETE policies: users cannot reset their own quota.

-- Reserve one session slot for the calling user if under the daily limit and outside the
-- minimum interval. Serialized per user with an advisory lock. Returns the usage row id, or null.
create or replace function public.reserve_session_slot(p_daily_limit integer, p_min_interval_seconds integer)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
  v_last timestamptz;
  v_id bigint;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));

  select count(*), max(created_at) into v_count, v_last
    from public.session_usage
   where owner_id = v_uid and created_at > now() - interval '24 hours';

  if v_count >= greatest(p_daily_limit, 0) then
    return null;
  end if;
  if v_last is not null and v_last > now() - make_interval(secs => greatest(p_min_interval_seconds, 0)) then
    return null;
  end if;

  insert into public.session_usage (owner_id) values (v_uid) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.reserve_session_slot(integer, integer) from public, anon;
grant execute on function public.reserve_session_slot(integer, integer) to authenticated;

create or replace function public.attach_session_connection(p_usage_id bigint, p_connection_id text)
returns void
language sql security definer set search_path = '' as $$
  update public.session_usage set connection_id = p_connection_id
   where id = p_usage_id and owner_id = auth.uid() and connection_id is null;
$$;
revoke all on function public.attach_session_connection(bigint, text) from public, anon;
grant execute on function public.attach_session_connection(bigint, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: live cross-device sync of the inspection row (D-025). RLS applies.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'inspections'
  ) then
    alter publication supabase_realtime add table public.inspections;
  end if;
end;
$$;
