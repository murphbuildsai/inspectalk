-- 0006: per-plan voice allowances (D-071). Run after 0005. Safe to re-run.
--
-- Voice minutes are the real cost (Napster hosted model, about $0.058/min, rounded UP per session,
-- 1-minute minimum). The database decides how long each session may run:
--   * anonymous guest ("Try the demo"): ONE session, at most p_guest_minutes
--   * shared demo account (is_demo, signed in with the demo password): sessions of p_guest_minutes
--   * free member: a ONE-TIME trial of p_trial_minutes in total, across all sessions
--   * pro member: sessions of p_max_minutes (monthly allowance comes with billing)
-- The existing per-user daily limit, global daily cap and running-sessions cap still apply to everyone.

alter table public.session_usage add column if not exists max_minutes integer;

-- Minutes a user has used, as Napster bills them: each session rounded up to whole minutes, at least 1,
-- capped at that session's allowance. A session still open counts in full (its whole allowance is reserved),
-- so opening two sessions at once can't stretch a trial. Failed starts don't count.
create or replace function public.voice_minutes_used(p_uid uuid)
returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(
    case
      when s.ended_at is null then coalesce(s.max_minutes, 8)
      else least(
        coalesce(s.max_minutes, 8),
        greatest(1, ceil(extract(epoch from (s.ended_at - s.created_at)) / 60.0)::integer)
      )
    end
  ), 0)::integer
  from public.session_usage s
  where s.owner_id = p_uid and coalesce(s.end_reason, '') <> 'create_failed';
$$;
revoke all on function public.voice_minutes_used(uuid) from public, anon, authenticated;

-- Returns (usage_id, allowed_minutes). usage_id > 0 on success, or a negative code:
--   -1 per-user daily limit · -2 too soon after the last session · -3 global daily cap · -4 too many active
--   -5 guest demo session already used · -6 free voice trial used up
create or replace function public.reserve_session_slot_v3(
  p_daily_limit integer,
  p_min_interval_seconds integer,
  p_global_daily_limit integer,
  p_max_active integer,
  p_max_minutes integer,
  p_guest_minutes integer,
  p_trial_minutes integer
)
returns table (usage_id bigint, allowed_minutes integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_anon boolean;
  v_demo boolean;
  v_plan text;
  v_allowed integer;
  v_count integer;
  v_last timestamptz;
  v_id bigint;
  v_max integer := greatest(p_max_minutes, 1);
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('sitescribe:session-slots', 0));

  select coalesce(u.is_anonymous, false) into v_anon from auth.users u where u.id = v_uid;
  select coalesce(p.is_demo, false), coalesce(p.plan, 'free') into v_demo, v_plan
    from public.profiles p where p.id = v_uid;

  if coalesce(v_anon, false) then
    if exists (select 1 from public.session_usage s
                where s.owner_id = v_uid and coalesce(s.end_reason, '') <> 'create_failed') then
      return query select -5::bigint, 0; return;
    end if;
    v_allowed := least(greatest(p_guest_minutes, 1), v_max);
  elsif coalesce(v_demo, false) then
    v_allowed := least(greatest(p_guest_minutes, 1), v_max);
  elsif v_plan = 'pro' then
    v_allowed := v_max;
  else
    v_allowed := least(v_max, greatest(p_trial_minutes, 0) - public.voice_minutes_used(v_uid));
    if v_allowed <= 0 then
      return query select -6::bigint, 0; return;
    end if;
  end if;

  select count(*), max(created_at) into v_count, v_last
    from public.session_usage
   where owner_id = v_uid and created_at > now() - interval '24 hours';
  if v_count >= greatest(p_daily_limit, 0) then return query select -1::bigint, 0; return; end if;
  if v_last is not null and v_last > now() - make_interval(secs => greatest(p_min_interval_seconds, 0)) then
    return query select -2::bigint, 0; return;
  end if;

  select count(*) into v_count from public.session_usage where created_at > now() - interval '24 hours';
  if v_count >= greatest(p_global_daily_limit, 0) then return query select -3::bigint, 0; return; end if;

  select count(*) into v_count
    from public.session_usage s
   where s.ended_at is null and s.created_at > now() - make_interval(mins => coalesce(s.max_minutes, v_max));
  if v_count >= greatest(p_max_active, 0) then return query select -4::bigint, 0; return; end if;

  insert into public.session_usage (owner_id, max_minutes) values (v_uid, v_allowed) returning id into v_id;
  return query select v_id, v_allowed;
end;
$$;
revoke all on function public.reserve_session_slot_v3(integer, integer, integer, integer, integer, integer, integer) from public, anon;
grant execute on function public.reserve_session_slot_v3(integer, integer, integer, integer, integer, integer, integer) to authenticated;

-- What the signed-in user has left, for the Avery panel. Never reveals anyone else's usage.
create or replace function public.my_voice_allowance(p_guest_minutes integer, p_trial_minutes integer)
returns table (tier text, used_minutes integer, remaining_minutes integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_anon boolean;
  v_demo boolean;
  v_plan text;
  v_used integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select coalesce(u.is_anonymous, false) into v_anon from auth.users u where u.id = v_uid;
  select coalesce(p.is_demo, false), coalesce(p.plan, 'free') into v_demo, v_plan from public.profiles p where p.id = v_uid;
  v_used := public.voice_minutes_used(v_uid);
  if coalesce(v_anon, false) then
    return query select 'guest'::text, v_used, case when v_used > 0 then 0 else greatest(p_guest_minutes, 0) end;
  elsif coalesce(v_demo, false) then
    return query select 'demo'::text, v_used, null::integer;
  elsif v_plan = 'pro' then
    return query select 'pro'::text, v_used, null::integer;
  else
    return query select 'free'::text, v_used, greatest(greatest(p_trial_minutes, 0) - v_used, 0);
  end if;
end;
$$;
revoke all on function public.my_voice_allowance(integer, integer) from public, anon;
grant execute on function public.my_voice_allowance(integer, integer) to authenticated;

-- Time limit: each session's own allowance (falls back to p_max_minutes for older rows).
create or replace function public.claim_overdue_sessions(p_max_minutes integer)
returns table (usage_id bigint, connection_id text)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  return query
  update public.session_usage su
     set ended_at = now(), end_reason = 'time_limit'
   where su.id in (
     select s.id from public.session_usage s
      where s.ended_at is null and s.connection_id is not null
        and s.created_at < now() - make_interval(mins => coalesce(s.max_minutes, greatest(p_max_minutes, 1)))
      order by s.created_at
      limit 20
      for update skip locked
   )
  returning su.id, su.connection_id;
end;
$$;
revoke all on function public.claim_overdue_sessions(integer) from public, anon;
grant execute on function public.claim_overdue_sessions(integer) to authenticated;
