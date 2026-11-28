-- 0004: private guest workspaces for "Try the demo" (D-064).
-- Each demo visitor signs in anonymously and gets their own account, inspection and photos, so judges never see or
-- reset each other's work. Guests are flagged is_demo, so the existing 24-hour photo cleanup (D-059) applies to them.
-- Run once in the Supabase SQL editor, AND turn on Authentication → Sign In / Providers → "Allow anonymous sign-ins".
-- Safe to re-run.

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, is_demo)
  values (new.id, coalesce(new.is_anonymous, false))
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Guests can't turn the flag off for themselves (profiles: update own lets a user edit their own row).
create or replace function public.keep_demo_flag()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_demo is distinct from old.is_demo and coalesce((select auth.role()), '') <> 'service_role' then
    new.is_demo := old.is_demo;
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_keep_demo_flag on public.profiles;
create trigger profiles_keep_demo_flag before update on public.profiles
  for each row execute function public.keep_demo_flag();
