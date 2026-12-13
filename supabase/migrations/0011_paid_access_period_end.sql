-- 0011: paid access ends with the paid period (D-089). Run after 0010. Safe to re-run.
--
-- Until now access_tier gave paid access for as long as the profile said plan solo/pro/inspector with status
-- active/trialing/past_due, with no look at current_period_end. If Stripe's "subscription ended" webhook never
-- arrived, a cancelled plan stayed paid forever. Now a paid plan also needs a current period that ended less
-- than 3 days ago (renewals move current_period_end forward through customer.subscription.updated; the 3 days
-- cover slow or retried webhooks). After that the member falls back to their trial, if any, or expired.
-- Profiles with no period end recorded keep the old behaviour.

create or replace function public.access_tier(p_uid uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select case
    when coalesce(u.is_anonymous, false) then 'guest'
    when p.id is null then 'expired'
    when p.is_demo then 'demo'
    when p.plan in ('solo', 'pro', 'inspector')
         and coalesce(p.subscription_status, '') in ('active', 'trialing', 'past_due')
         and (p.current_period_end is null or p.current_period_end > now() - interval '3 days') then p.plan
    when p.trial_ends_at is not null and p.trial_ends_at > now() then 'trial'
    else 'expired'
  end
  from auth.users u left join public.profiles p on p.id = u.id
  where u.id = p_uid;
$$;
revoke all on function public.access_tier(uuid) from public, anon, authenticated;
