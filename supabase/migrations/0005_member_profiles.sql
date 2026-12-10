-- D-070: real member accounts. Run after 0001–0004. Safe to re-run.
alter table public.profiles add column if not exists company text;
alter table public.profiles add column if not exists plan text not null default 'free';
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

alter table public.profiles drop constraint if exists profiles_company_check;
alter table public.profiles add constraint profiles_company_check
  check (company is null or char_length(company) between 1 and 80);
alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check check (plan in ('free', 'pro'));

-- Preserve 0004's anonymous guest flag and conflict handling exactly.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, is_demo, display_name)
  values (
    new.id,
    coalesce(new.is_anonymous, false),
    case when coalesce(new.is_anonymous, false) then null
      else left(coalesce(
        nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
        nullif(btrim(new.raw_user_meta_data ->> 'name'), '')
      ), 60)
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Keep the existing demo guard, including the service_role exception, and extend it to plan.
create or replace function public.keep_demo_flag()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_demo is distinct from old.is_demo and coalesce((select auth.role()), '') <> 'service_role' then
    new.is_demo := old.is_demo;
  end if;
  if new.plan is distinct from old.plan and coalesce((select auth.role()), '') <> 'service_role' then
    new.plan := old.plan;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists profiles_keep_demo_flag on public.profiles;
create trigger profiles_keep_demo_flag before update on public.profiles
  for each row execute function public.keep_demo_flag();

-- 0003 already supplies SELECT and DELETE policies on finding-photos restricted by owns_photo_path.
-- Storage objects must be removed through its API BEFORE deleting inspections; SQL-only deletion
-- leaves underlying files behind and removing inspections first loses the ownership proof.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and not is_demo)
     or exists (select 1 from auth.users where id = v_uid and is_anonymous) then
    raise exception 'member account required' using errcode = '42501';
  end if;
  if exists (
    select 1 from storage.objects o
    where o.bucket_id = 'finding-photos' and public.owns_photo_path(o.name)
  ) then
    raise exception 'remove account photos through Storage first' using errcode = '55000';
  end if;
  -- Verified in 0001: profiles, inspections, audit_events and session_usage all cascade
  -- from auth.users; audit_events also cascades from inspections. 0002–0004 add no
  -- non-cascading account FKs. properties is shared fictional reference data, not user data.
  delete from auth.users where id = v_uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
