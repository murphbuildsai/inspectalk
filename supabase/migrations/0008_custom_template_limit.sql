-- 0008: enforce the 50-template member cap even when requests arrive concurrently (D-072).
-- The API still performs its own count for a friendly early error. Run after 0007.
create or replace function public.check_member_template_limit()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  demo boolean;
begin
  if auth.uid() is null or new.owner_id is distinct from auth.uid() or new.org_id is not null
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'MEMBER_ACCOUNT_REQUIRED';
  end if;
  -- Serialize creates for this member. The count below sees earlier committed inserts.
  select is_demo into demo from public.profiles where id = auth.uid() for update;
  if not found or demo is distinct from false then
    raise exception 'MEMBER_ACCOUNT_REQUIRED';
  end if;
  if (select count(*) from public.inspection_templates where owner_id = new.owner_id) >= 50 then
    raise exception 'TEMPLATE_LIMIT';
  end if;
  return new;
end;
$$;
revoke all on function public.check_member_template_limit() from public, anon, authenticated;
drop trigger if exists member_template_limit on public.inspection_templates;
create trigger member_template_limit before insert on public.inspection_templates
  for each row execute function public.check_member_template_limit();
