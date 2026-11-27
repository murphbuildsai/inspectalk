-- SiteScribe Phase 5: durable spend caps for a serverless deployment (D-055).
-- Run once in the Supabase SQL editor after 0001. Safe to re-run.
--
-- On Vercel there is no long-lived server process, so in-memory guards and setTimeout-based
-- auto-end don't hold. Every rule that protects the Napster budget lives here instead:
--   * per-user daily limit and minimum interval (as in 0001)
--   * a GLOBAL daily cap across all users
--   * a cap on sessions running at the same time
--   * a time limit: overdue sessions are claimed so the server can end them at Napster

alter table public.session_usage add column if not exists ended_at timestamptz;
alter table public.session_usage add column if not exists end_reason text;
create index if not exists session_usage_created_idx on public.session_usage (created_at desc);
create index if not exists session_usage_open_idx on public.session_usage (created_at) where ended_at is null;

-- Returns the new usage id (> 0), or a negative code:
--   -1 per-user daily limit · -2 too soon after the last session · -3 global daily cap · -4 too many active
create or replace function public.reserve_session_slot_v2(
  p_daily_limit integer,
  p_min_interval_seconds integer,
  p_global_daily_limit integer,
  p_max_active integer,
  p_max_minutes integer
)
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
  -- One global lock: reservations are rare, and this makes the global counts exact.
  perform pg_advisory_xact_lock(hashtextextended('sitescribe:session-slots', 0));

  select count(*), max(created_at) into v_count, v_last
    from public.session_usage
   where owner_id = v_uid and created_at > now() - interval '24 hours';
  if v_count >= greatest(p_daily_limit, 0) then return -1; end if;
  if v_last is not null and v_last > now() - make_interval(secs => greatest(p_min_interval_seconds, 0)) then
    return -2;
  end if;

  select count(*) into v_count from public.session_usage where created_at > now() - interval '24 hours';
  if v_count >= greatest(p_global_daily_limit, 0) then return -3; end if;

  select count(*) into v_count
    from public.session_usage
   where ended_at is null and created_at > now() - make_interval(mins => greatest(p_max_minutes, 1));
  if v_count >= greatest(p_max_active, 0) then return -4; end if;

  insert into public.session_usage (owner_id) values (v_uid) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.reserve_session_slot_v2(integer, integer, integer, integer, integer) from public, anon;
grant execute on function public.reserve_session_slot_v2(integer, integer, integer, integer, integer) to authenticated;

-- The owner ends their own session. Returns the Napster connection id if it was still open, else null.
create or replace function public.end_session_usage(p_usage_id bigint, p_reason text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_conn text;
begin
  update public.session_usage
     set ended_at = now(), end_reason = left(coalesce(p_reason, 'ended'), 40)
   where id = p_usage_id and owner_id = auth.uid() and ended_at is null
  returning connection_id into v_conn;
  return v_conn;
end;
$$;
revoke all on function public.end_session_usage(bigint, text) from public, anon;
grant execute on function public.end_session_usage(bigint, text) to authenticated;

-- Time limit: marks up to 20 overdue sessions (any user) as ended and returns their connection ids,
-- so the server can close them at Napster. Connection ids are not credentials (ending one needs the
-- server-only API key). Called by the server with a signed-in user's client.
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
        and s.created_at < now() - make_interval(mins => greatest(p_max_minutes, 1))
      order by s.created_at
      limit 20
      for update skip locked
   )
  returning su.id, su.connection_id;
end;
$$;
revoke all on function public.claim_overdue_sessions(integer) from public, anon;
grant execute on function public.claim_overdue_sessions(integer) to authenticated;
