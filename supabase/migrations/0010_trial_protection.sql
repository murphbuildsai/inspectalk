-- 0010: trial abuse protection (D-075). Run after 0009. Safe to re-run.
--
-- 1. One trial per email: a peppered SHA-256 fingerprint of each member's normalized email is kept in
--    private.trial_claims, which account deletion does NOT clear. A repeat email signs up with the trial already over.
--    Gmail dots and +tags are ignored (j.doe+1@gmail.com = jdoe@gmail.com); other domains ignore +tags only.
-- 2. At most 3 new trials per network per day: /auth/callback reports a keyed hash of the visitor's network
--    (never the raw IP) through register_trial_network(); the 4th new account from it in 24 hours gets no trial.
-- 3. trial_usage_report() feeds the daily alert (service role only).
-- Blocked trials still get an account: they can view the demo, inspect by hand and choose a plan.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.settings (key text primary key, value text not null);
insert into private.settings (key, value)
  values ('trial_pepper', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  on conflict (key) do nothing;

create table if not exists private.trial_claims (
  email_hash text primary key,
  claimed_at timestamptz not null default now()
);
create table if not exists private.trial_networks (
  user_id uuid primary key,
  network_hash text not null,
  created_at timestamptz not null default now(),
  limited boolean not null default false
);
create index if not exists trial_networks_hash_idx on private.trial_networks (network_hash, created_at desc);
create table if not exists private.trial_blocks (
  id bigint generated always as identity primary key,
  reason text not null check (reason in ('email_reused', 'network_limit')),
  created_at timestamptz not null default now()
);

create or replace function private.email_fingerprint(p_email text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_local text := split_part(v_email, '@', 1);
  v_domain text := split_part(v_email, '@', 2);
  v_pepper text;
begin
  if v_email = '' or v_domain = '' then return null; end if;
  v_local := split_part(v_local, '+', 1);
  if v_domain in ('gmail.com', 'googlemail.com') then
    v_local := replace(v_local, '.', '');
    v_domain := 'gmail.com';
  end if;
  select value into v_pepper from private.settings where key = 'trial_pepper';
  return encode(sha256(convert_to(v_pepper || ':' || v_local || '@' || v_domain, 'UTF8')), 'hex');
end;
$$;
revoke all on function private.email_fingerprint(text) from public, anon, authenticated;

-- Every existing member's email has had its trial (0009 gave them one).
insert into private.trial_claims (email_hash)
  select private.email_fingerprint(u.email) from auth.users u
   where not coalesce(u.is_anonymous, false) and private.email_fingerprint(u.email) is not null
  on conflict (email_hash) do nothing;

-- Only trusted database code (this migration's functions) may change trial_ends_at for a member.
create or replace function public.keep_demo_flag()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((select auth.role()), '') <> 'service_role'
     and coalesce(current_setting('inspectalk.trusted_trial_change', true), '') <> 'on' then
    new.is_demo := old.is_demo;
    new.plan := old.plan;
    new.trial_ends_at := old.trial_ends_at;
    new.stripe_customer_id := old.stripe_customer_id;
    new.subscription_status := old.subscription_status;
    new.current_period_start := old.current_period_start;
    new.current_period_end := old.current_period_end;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- New members: a 14-day trial, unless this email (fingerprint) already had one.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_anon boolean := coalesce(new.is_anonymous, false);
  v_hash text;
  v_claimed text;
  v_trial timestamptz;
begin
  if not v_anon then
    v_hash := private.email_fingerprint(new.email);
    if v_hash is null then
      v_trial := now() + interval '14 days';
    else
      insert into private.trial_claims (email_hash) values (v_hash)
        on conflict (email_hash) do nothing
        returning email_hash into v_claimed;
      if v_claimed is not null then
        v_trial := now() + interval '14 days';
      else
        v_trial := now();
        insert into private.trial_blocks (reason) values ('email_reused');
      end if;
    end if;
  end if;

  insert into public.profiles (id, is_demo, display_name, trial_ends_at)
  values (
    new.id,
    v_anon,
    case when v_anon then null
      else left(coalesce(
        nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
        nullif(btrim(new.raw_user_meta_data ->> 'name'), '')
      ), 60)
    end,
    v_trial
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Called once by /auth/callback right after a member signs in. Only acts on accounts created in the last
-- 15 minutes that still have a trial; records the network and ends the trial if 3+ other new trials came
-- from the same network in the last 24 hours. Returns 'ok', 'limited' or 'skipped'.
create or replace function public.register_trial_network(p_network_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_created timestamptz;
  v_anon boolean;
  v_trial timestamptz;
  v_others integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_network_hash is null or p_network_hash !~ '^[a-f0-9]{64}$' then return 'skipped'; end if;
  select u.created_at, coalesce(u.is_anonymous, false) into v_created, v_anon from auth.users u where u.id = v_uid;
  select p.trial_ends_at into v_trial from public.profiles p where p.id = v_uid;
  if v_anon or v_created is null or v_created < now() - interval '15 minutes'
     or v_trial is null or v_trial <= now() then
    return 'skipped';
  end if;
  if exists (select 1 from private.trial_networks t where t.user_id = v_uid) then return 'skipped'; end if;

  perform pg_advisory_xact_lock(hashtextextended('inspectalk:trial-network:' || p_network_hash, 0));
  select count(*) into v_others from private.trial_networks t
   where t.network_hash = p_network_hash and t.created_at > now() - interval '24 hours' and not t.limited;

  if v_others >= 3 then
    insert into private.trial_networks (user_id, network_hash, limited) values (v_uid, p_network_hash, true);
    insert into private.trial_blocks (reason) values ('network_limit');
    perform set_config('inspectalk.trusted_trial_change', 'on', true);
    update public.profiles set trial_ends_at = now() where id = v_uid;
    return 'limited';
  end if;
  insert into private.trial_networks (user_id, network_hash) values (v_uid, p_network_hash);
  return 'ok';
end;
$$;
revoke all on function public.register_trial_network(text) from public, anon;
grant execute on function public.register_trial_network(text) to authenticated;

-- Numbers for the daily alert (D-075). Service role only.
create or replace function public.trial_usage_report()
returns table (new_members_24h integer, trials_blocked_24h integer, trial_voice_minutes_24h integer,
               paid_voice_minutes_24h integer, guest_voice_minutes_24h integer)
language sql stable security definer set search_path = '' as $$
  with recent as (
    select s.owner_id,
           greatest(1, ceil(extract(epoch from (coalesce(s.ended_at, now()) - s.created_at)) / 60.0)::integer) as minutes
      from public.session_usage s
     where s.created_at > now() - interval '24 hours' and coalesce(s.end_reason, '') <> 'create_failed'
  ), tiered as (
    select r.minutes, public.access_tier(r.owner_id) as tier from recent r
  )
  select
    (select count(*) from auth.users u where u.created_at > now() - interval '24 hours' and not coalesce(u.is_anonymous, false))::integer,
    (select count(*) from private.trial_blocks b where b.created_at > now() - interval '24 hours')::integer,
    coalesce((select sum(minutes) from tiered where tier in ('trial', 'expired')), 0)::integer,
    coalesce((select sum(minutes) from tiered where tier in ('solo', 'pro', 'inspector')), 0)::integer,
    coalesce((select sum(minutes) from tiered where tier in ('guest', 'demo')), 0)::integer;
$$;
revoke all on function public.trial_usage_report() from public, anon, authenticated;
grant execute on function public.trial_usage_report() to service_role;
