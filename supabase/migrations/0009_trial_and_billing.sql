-- 0009: 14-day Pro trial, paid plans and billing state (D-073). Run after 0008. Safe to re-run.
--
-- Tiers (worked out by public.access_tier, used for voice AND for starting inspections):
--   guest   anonymous "Try the demo"          one short voice session (0006 rules)
--   demo    shared demo account                short sessions (0006 rules)
--   trial   member, trial_ends_at in future    p_trial_minutes of voice in total
--   solo    paid Solo subscription             p_solo_minutes per billing period
--   pro     paid Pro subscription              p_pro_minutes per billing period
--   inspector paid Inspector subscription      p_inspector_minutes per billing period
-- Paid sessions run until the member's minutes run out (capped at p_paid_session_minutes, D-073).
--   expired member, trial over, no paid plan   read-only: no new inspections, no voice
-- Billing columns are written only by the server's Stripe webhook (service role). Members can't change them.

-- Heartbeat (D-073): the app reports in every minute while Avery is live; silence for ~2 minutes ends the session.
alter table public.session_usage add column if not exists last_seen_at timestamptz;

alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check check (plan in ('free', 'solo', 'pro', 'inspector'));
alter table public.profiles add column if not exists trial_ends_at timestamptz;
alter table public.profiles add column if not exists stripe_customer_id text;
alter table public.profiles add column if not exists subscription_status text;
alter table public.profiles add column if not exists current_period_start timestamptz;
alter table public.profiles add column if not exists current_period_end timestamptz;
create unique index if not exists profiles_stripe_customer_idx on public.profiles (stripe_customer_id) where stripe_customer_id is not null;

-- Every existing member starts a fresh 14-day trial today.
update public.profiles p set trial_ends_at = now() + interval '14 days'
 where p.trial_ends_at is null and not p.is_demo;

-- New members get the trial at sign-up (keeps 0005's guest and display-name logic).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, is_demo, display_name, trial_ends_at)
  values (
    new.id,
    coalesce(new.is_anonymous, false),
    case when coalesce(new.is_anonymous, false) then null
      else left(coalesce(
        nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
        nullif(btrim(new.raw_user_meta_data ->> 'name'), '')
      ), 60)
    end,
    case when coalesce(new.is_anonymous, false) then null else now() + interval '14 days' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Members may edit their name and company only; plan, trial and billing fields belong to the server.
create or replace function public.keep_demo_flag()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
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
drop trigger if exists profiles_keep_demo_flag on public.profiles;
create trigger profiles_keep_demo_flag before update on public.profiles
  for each row execute function public.keep_demo_flag();

-- Voice minutes used since a moment (billing period start, or ever for the trial). Same counting as 0006.
create or replace function public.voice_minutes_used_since(p_uid uuid, p_since timestamptz)
returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(
    case
      -- Still open: count the time so far. The heartbeat sweep closes dead sessions within ~2 minutes.
      when s.ended_at is null then least(coalesce(s.max_minutes, 8),
                 greatest(1, ceil(extract(epoch from (now() - s.created_at)) / 60.0)::integer))
      else least(coalesce(s.max_minutes, 8),
                 greatest(1, ceil(extract(epoch from (s.ended_at - s.created_at)) / 60.0)::integer))
    end
  ), 0)::integer
  from public.session_usage s
  where s.owner_id = p_uid and coalesce(s.end_reason, '') <> 'create_failed'
    and (p_since is null or s.created_at >= p_since);
$$;
revoke all on function public.voice_minutes_used_since(uuid, timestamptz) from public, anon, authenticated;

-- The caller's tier, as one word. Paid plans count while Stripe says active, trialing or past_due (grace).
create or replace function public.access_tier(p_uid uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select case
    when coalesce(u.is_anonymous, false) then 'guest'
    when p.id is null then 'expired'
    when p.is_demo then 'demo'
    when p.plan in ('solo', 'pro', 'inspector') and coalesce(p.subscription_status, '') in ('active', 'trialing', 'past_due') then p.plan
    when p.trial_ends_at is not null and p.trial_ends_at > now() then 'trial'
    else 'expired'
  end
  from auth.users u left join public.profiles p on p.id = u.id
  where u.id = p_uid;
$$;
revoke all on function public.access_tier(uuid) from public, anon, authenticated;

-- What the signed-in user can do right now: tier, voice used/left, session length, and whether they can start inspections.
create or replace function public.my_access(
  p_guest_minutes integer, p_trial_minutes integer, p_solo_minutes integer, p_pro_minutes integer, p_member_session_minutes integer,
  p_inspector_minutes integer, p_paid_session_minutes integer
)
returns table (tier text, used_minutes integer, remaining_minutes integer, session_minutes integer, can_start_inspections boolean,
               trial_ends_at timestamptz, period_end timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_tier text;
  v_used integer;
  v_budget integer;
  v_trial timestamptz;
  v_start timestamptz;
  v_end timestamptz;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  v_tier := coalesce(public.access_tier(v_uid), 'expired');
  select p.trial_ends_at, p.current_period_start, p.current_period_end into v_trial, v_start, v_end
    from public.profiles p where p.id = v_uid;

  if v_tier in ('solo', 'pro', 'inspector') then
    v_used := public.voice_minutes_used_since(v_uid, coalesce(v_start, now() - interval '30 days'));
    v_budget := case v_tier when 'inspector' then p_inspector_minutes when 'pro' then p_pro_minutes else p_solo_minutes end;
  elsif v_tier = 'trial' then
    v_used := public.voice_minutes_used_since(v_uid, null);
    v_budget := p_trial_minutes;
  elsif v_tier = 'guest' then
    v_used := public.voice_minutes_used_since(v_uid, null);
    v_budget := case when v_used > 0 then 0 else p_guest_minutes end;
    v_used := v_used; -- guests: one session, whatever its length
  else
    v_used := public.voice_minutes_used_since(v_uid, null);
    v_budget := null; -- demo: unlimited sessions within the daily caps; expired: none
  end if;

  return query select
    v_tier,
    v_used,
    case
      when v_tier = 'expired' then 0
      when v_tier = 'demo' then null
      when v_tier = 'guest' then v_budget
      else greatest(v_budget - v_used, 0)
    end,
    case
      when v_tier in ('solo', 'pro', 'inspector') then greatest(p_paid_session_minutes, 1)
      when v_tier = 'trial' then greatest(p_member_session_minutes, 1)
      else greatest(p_guest_minutes, 1)
    end,
    v_tier in ('trial', 'solo', 'pro', 'inspector'),
    v_trial,
    v_end;
end;
$$;
revoke all on function public.my_access(integer, integer, integer, integer, integer, integer, integer) from public, anon;
grant execute on function public.my_access(integer, integer, integer, integer, integer, integer, integer) to authenticated;

-- Reserve a voice session under the caller's tier. Returns (usage_id, allowed_minutes); usage_id < 0 is a refusal:
--   -1 daily limit · -2 too soon · -3 global daily cap · -4 too many running
--   -5 guest session used · -6 plan or trial minutes used up · -7 trial over and no paid plan · -8 already live elsewhere
create or replace function public.reserve_session_slot_v4(
  p_daily_limit integer, p_min_interval_seconds integer, p_global_daily_limit integer, p_max_active integer,
  p_member_daily_limit integer,
  p_guest_minutes integer, p_trial_minutes integer, p_solo_minutes integer, p_pro_minutes integer, p_member_session_minutes integer,
  p_inspector_minutes integer, p_paid_session_minutes integer
)
returns table (usage_id bigint, allowed_minutes integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_access record;
  v_allowed integer;
  v_count integer;
  v_last timestamptz;
  v_id bigint;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('sitescribe:session-slots', 0));

  select * into v_access from public.my_access(p_guest_minutes, p_trial_minutes, p_solo_minutes, p_pro_minutes, p_member_session_minutes,
    p_inspector_minutes, p_paid_session_minutes);
  if v_access.tier = 'expired' then return query select -7::bigint, 0; return; end if;
  if v_access.tier = 'guest' and coalesce(v_access.remaining_minutes, 0) <= 0 then return query select -5::bigint, 0; return; end if;
  if v_access.tier in ('trial', 'solo', 'pro', 'inspector') and coalesce(v_access.remaining_minutes, 0) <= 0 then
    return query select -6::bigint, 0; return;
  end if;
  v_allowed := case
    when v_access.remaining_minutes is null then v_access.session_minutes
    else least(v_access.session_minutes, v_access.remaining_minutes)
  end;

  select count(*), max(created_at) into v_count, v_last
    from public.session_usage where owner_id = v_uid and created_at > now() - interval '24 hours';
  -- Members are limited by their minutes; the per-day cap only stops runaway reconnects (an Inspector may need many sessions a day).
  if v_count >= greatest(case when v_access.tier in ('trial', 'solo', 'pro', 'inspector') then greatest(p_member_daily_limit, p_daily_limit) else p_daily_limit end, 0) then
    return query select -1::bigint, 0; return;
  end if;
  if v_last is not null and v_last > now() - make_interval(secs => greatest(p_min_interval_seconds, 0)) then
    return query select -2::bigint, 0; return;
  end if;
  -- One live session per person: minutes can't be spent twice at once from two devices.
  if exists (select 1 from public.session_usage s where s.owner_id = v_uid and s.ended_at is null
               and s.created_at > now() - make_interval(mins => coalesce(s.max_minutes, 30))) then
    return query select -8::bigint, 0; return;
  end if;
  select count(*) into v_count from public.session_usage where created_at > now() - interval '24 hours';
  if v_count >= greatest(p_global_daily_limit, 0) then return query select -3::bigint, 0; return; end if;
  select count(*) into v_count from public.session_usage s
   where s.ended_at is null and s.created_at > now() - make_interval(mins => coalesce(s.max_minutes, 30));
  if v_count >= greatest(p_max_active, 0) then return query select -4::bigint, 0; return; end if;

  insert into public.session_usage (owner_id, max_minutes) values (v_uid, v_allowed) returning id into v_id;
  return query select v_id, v_allowed;
end;
$$;
revoke all on function public.reserve_session_slot_v4(integer, integer, integer, integer, integer, integer, integer, integer, integer, integer, integer, integer) from public, anon;
grant execute on function public.reserve_session_slot_v4(integer, integer, integer, integer, integer, integer, integer, integer, integer, integer, integer, integer) to authenticated;

-- The app's "still here" signal while Avery is live. Returns false if the session is already over (the app then ends it).
create or replace function public.session_heartbeat(p_usage_id bigint)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  update public.session_usage set last_seen_at = now()
   where id = p_usage_id and owner_id = auth.uid() and ended_at is null;
  return found;
end;
$$;
revoke all on function public.session_heartbeat(bigint) from public, anon;
grant execute on function public.session_heartbeat(bigint) to authenticated;

-- Close sessions that hit their time limit OR stopped reporting in (phone died, tab killed, no signal).
-- A lost session is charged up to its last heartbeat plus one minute, never its full allowance.
create or replace function public.claim_overdue_sessions(p_max_minutes integer)
returns table (usage_id bigint, connection_id text)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  return query
  update public.session_usage su
     set ended_at = case
           when su.created_at < now() - make_interval(mins => coalesce(su.max_minutes, greatest(p_max_minutes, 1))) then now()
           else least(now(), coalesce(su.last_seen_at, su.created_at) + interval '1 minute')
         end,
         end_reason = case
           when su.created_at < now() - make_interval(mins => coalesce(su.max_minutes, greatest(p_max_minutes, 1))) then 'time_limit'
           else 'heartbeat_lost'
         end
   where su.id in (
     select s.id from public.session_usage s
      where s.ended_at is null and s.connection_id is not null
        and (s.created_at < now() - make_interval(mins => coalesce(s.max_minutes, greatest(p_max_minutes, 1)))
             or coalesce(s.last_seen_at, s.created_at) < now() - interval '150 seconds')
      order by s.created_at
      limit 50
      for update skip locked
   )
  returning su.id, su.connection_id;
end;
$$;
revoke all on function public.claim_overdue_sessions(integer) from public, anon;
grant execute on function public.claim_overdue_sessions(integer) to authenticated;
