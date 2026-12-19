# Deploying Inspectalk (Phase 5)

GitHub repo → Vercel import (D-057). Every push to `main` redeploys production; other branches get preview URLs.
Steps marked **You** need your accounts or secrets; Claude never sees secret values.

## 1. Supabase: run migration 0002 (You, about 1 minute)

Supabase dashboard → **SQL editor** → paste all of `supabase/migrations/0002_phase5_spend_caps.sql` → **Run**.
It adds the global daily cap, the running-sessions cap and the time-limit sweep (D-055). Until it runs, starting a
session shows "Couldn't check your session allowance", locally too.

**Migration 0003 (photo evidence):** also run `supabase/migrations/0003_photo_evidence.sql` once. It creates the private
`finding-photos` bucket and its access rules. Without it, Add photo fails on the deployed site.

**Migration 0004 (private guest workspaces):** run `supabase/migrations/0004_guest_workspaces.sql` once, then turn on
**Authentication → Sign In / Providers → Allow anonymous sign-ins**. Each "Try the demo" visitor then gets their own
account and inspection. Until both are done, "Try the demo" falls back to the shared demo account.

## 2. GitHub (You + Claude)

1. Claude installs the GitHub CLI (`winget install GitHub.cli`).
2. **You** sign in: run `gh auth login` in a terminal and follow the browser prompt.
3. Claude creates the repo you approve (name and visibility) and pushes `main`. Before any push,
   `npm run check:repo-secrets` must pass (it searches every commit for the real secret values).

## 3. Vercel (You)

Vercel dashboard → **Add New… → Project** → import the GitHub repo. Framework: Next.js (detected). Leave the build
command as is. Before the first deploy, open **Environment Variables** and add these for *Production* and
*Preview*. Type the secret values yourself; copy them from your `.env.local`.

| Name | Value | Secret? |
|---|---|---|
| `NAPSTER_API_KEY` | your key | **yes** |
| `NAPSTER_AGENT_ID` | `06420d90-a3ad-4d9b-b2cf-7e842420a5c9` | no |
| `SITESCRIBE_LIVE_SESSIONS_ENABLED` | `true` (set `false` to switch off all paid sessions) | no |
| `NEXT_PUBLIC_SUPABASE_URL` | from `.env.local` | public by design |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | from `.env.local` | public by design |
| `SITESCRIBE_IDENTITY_SECRET` | same as `.env.local` (keeps Avery's memory of you) | **yes** |
| `SITESCRIBE_DEMO_ENABLED` | `true` | no |
| `SITESCRIBE_DEMO_EMAIL` | `demo@sitescribe.test` | no |
| `SITESCRIBE_DEMO_PASSWORD` | from `.env.local` | **yes** |
| `SITESCRIBE_DAILY_SESSIONS_PER_USER` | `20` | no |
| `SITESCRIBE_GLOBAL_DAILY_SESSIONS` | `40` | no |
| `SITESCRIBE_MAX_ACTIVE_SESSIONS` | `3` | no |
| `SITESCRIBE_MAX_SESSION_MINUTES` | `8` | no |

Do **not** add `SUPABASE_SECRET_KEY` for the base app; since D-073 only the billing webhook uses it (see below). Never add a `NEXT_PUBLIC_` prefix to a secret.
Keep "Automatically expose System Environment Variables" on (default): the session endpoint trusts the deployment's
own `*.vercel.app` hostnames through them (D-056). For a custom domain, also set `SITESCRIBE_ALLOWED_HOSTS`.

## 4. Supabase Auth URLs (You)

Supabase → **Authentication → URL Configuration**:
- **Site URL**: your production URL, e.g. `https://sitescribe.vercel.app`
- **Redirect URLs**: add `https://<production-host>/auth/callback` and, for previews,
  `https://*-<your-vercel-team>.vercel.app/auth/callback`. Keep `http://localhost:3000/auth/callback`.

**Tips from the first deploy:** variable names must match exactly (one missing letter put the site in local mode);
Vercel applies variable changes only to a new deployment; `NEXT_PUBLIC_` values are baked in at build time, so
redeploy with the build cache off. To copy a secret without retyping it, link the Vercel CLI (`npx.cmd vercel login`,
`npx.cmd vercel link`; PowerShell blocks plain `npx`) and pipe the value from `.env.local` into `vercel env add
--sensitive`. Removing a variable with the CLI needs the owner's explicit approval.

## 5. Verify (Claude, free), then a live test (You, about $0.10)

Claude checks the deployed site without starting a session: pages load, the session endpoint refuses requests
without sign-in or from other sites, the bundle holds no secrets. Then you run the live voice test on the real URL,
on a laptop and on your phone, and Claude verifies it in Napster's records.

## Spend protection in production (D-055)

| Limit | Where | Default |
|---|---|---|
| Sessions per user per 24 h | Postgres | 20 |
| Sessions, all users, per 24 h | Postgres | 40 |
| Sessions running at once | Postgres | 3 |
| Minutes per session | Browser auto-end + server sweep | 8 |
| Kill switch | `SITESCRIBE_LIVE_SESSIONS_ENABLED=false` + redeploy | — |

Worst case at about $0.06 per minute: 40 × 8 min ≈ $19 a day. The sweep runs whenever someone starts or ends a session;
a tab left open is also stopped by the browser timer and the Napster player's inactivity check.

## Custom domain: inspectalk.app (D-068)

1. **You** buy `inspectalk.app` (Vercel → Domains is simplest; Cloudflare or Porkbun also work). `.app` forces HTTPS, which Vercel handles.
2. Vercel → Project → **Settings → Domains** → add `inspectalk.app` and `www.inspectalk.app`; make `inspectalk.app` primary and redirect `www` and `inspectalk.vercel.app` to it (308).
3. Environment variables (Production): `NEXT_PUBLIC_SITE_URL=https://inspectalk.app` and `SITESCRIBE_ALLOWED_HOSTS=inspectalk.app,www.inspectalk.app`. Redeploy with the build cache off (the value is baked in at build time).
4. Supabase → Authentication → URL Configuration: Site URL `https://inspectalk.app`; add `https://inspectalk.app/auth/callback` to Redirect URLs.
5. Google Search Console: add a **Domain** property for `inspectalk.app` (DNS TXT record), submit `https://inspectalk.app/sitemap.xml`, then **URL Inspection → Request indexing** for the home page.
6. Check: `https://inspectalk.app/robots.txt` lists the sitemap, and the home page source has `<meta name="robots" content="index, follow">`.

## Google sign-in (D-070)

1. **Google Cloud** (project `inspectalk`) → Google Auth Platform: branding done (app name Inspectalk, support email, External audience). Under **Branding** add the home page `https://inspectalk.app`, privacy `https://inspectalk.app/privacy`, terms `https://inspectalk.app/terms` and the authorized domain `inspectalk.app`; then **Audience → Publish app** (basic scopes only, so no Google review is needed).
2. **Clients → Create client → Web application**: authorized JavaScript origin `https://inspectalk.app` (add `http://localhost:3000` for local testing); authorized redirect URI `https://wfmrvhimqjhdrdqacfbu.supabase.co/auth/v1/callback`.
3. **Supabase → Authentication → Sign In / Providers → Google**: enable, paste the client ID; **you** paste the client secret (Claude never handles it). Save.
4. **Supabase → SQL editor**: run `supabase/migrations/0005_member_profiles.sql` once (safe to re-run).
5. Check: on inspectalk.app, Sign in → Continue with Google → you land in your inspection; your name shows in the account menu.

## Voice allowances (D-071)

1. Supabase → SQL editor: run `supabase/migrations/0006_voice_allowances.sql` once (after 0005). Until it runs, Start session shows "Couldn't check your session allowance".
2. Optional Vercel variables (defaults in brackets): `SITESCRIBE_GUEST_SESSION_MINUTES` [3], `SITESCRIBE_FREE_TRIAL_MINUTES` [15]. Pro sessions use `SITESCRIBE_MAX_SESSION_MINUTES` [8].
3. Giving someone Pro by hand (until billing exists): SQL editor → `update public.profiles set plan = 'pro' where id = '<user id>';` (the SQL editor runs as the database owner, so the guard trigger lets it through).

## Templates and real properties (D-072)

1. Supabase → SQL editor: run `supabase/migrations/0007_templates_and_properties.sql` once (after 0006). Done 2026-12-10.
2. Avery's instructions changed (Not inspected, real properties): run `npm run napster:ensure-agent -- --update` on your machine (uses your local `.env.local`; Claude never sees the key). Until then she won't know the not_inspected status.

## Trial, plans and billing (D-073)

1. **Supabase:** run `supabase/migrations/0009_trial_and_billing.sql` in the SQL editor **before** deploying the code (the app calls `my_access` and `reserve_session_slot_v4`).
2. **Vercel (Production):** `STRIPE_PRICE_SOLO`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_INSPECTOR` (Config), and the owner pastes the secrets `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `SUPABASE_SECRET_KEY` (Secret). Billing stays off (`BILLING_NOT_CONFIGURED`) until all six are set.
   This replaces the earlier rule "do not add SUPABASE_SECRET_KEY": the billing webhook needs it to update a member's plan. It is never `NEXT_PUBLIC_` and is only read in `src/server/billing/`.
3. Raise or delete the demo-era overrides `SITESCRIBE_GLOBAL_DAILY_SESSIONS` and `SITESCRIBE_MAX_ACTIVE_SESSIONS` in Vercel (code defaults: 1,000 and 25).
4. **Stripe (test mode first):** products Inspectalk Solo ($19), Pro ($79), Inspector ($179), monthly; webhook `https://inspectalk.app/api/billing/webhook` with `checkout.session.completed`, `customer.subscription.created/updated/deleted` and (D-089) `charge.refunded`; billing portal with plan switching between the three, cancellation and downgrades at period end.
5. Test with card 4242 4242 4242 4242, then repeat products, webhook, portal and keys in live mode.

## Refunds end the plan (D-089)

1. **Supabase:** run `supabase/migrations/0011_paid_access_period_end.sql` in the SQL editor (after 0010). Safe before or after the deploy.
2. **Stripe (live and test):** Developers → Webhooks → the `https://inspectalk.app/api/billing/webhook` endpoint → add the event `charge.refunded`. Without it a refund still changes nothing in the app.
3. A full refund of the latest payment now cancels the subscription at once. To refund someone and let them keep access to the end of the month, give a partial refund or cancel at period end without refunding.

## Daily trial alert (D-075)

Apply the separately supplied migration 0010 before deploying; `public.trial_usage_report()` requires the
service-role client configured by `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY`.
In Vercel Production, the owner pastes a random 32+ character `CRON_SECRET` as a Secret. When it exists,
Vercel automatically generates the cron Authorization header and sends `Bearer <CRON_SECRET>`.
`vercel.json` calls `/api/cron/trial-usage` daily at 13:17 UTC (`17 13 * * *`), compatible with the Hobby daily schedule.

Optionally set `ALERT_WEBHOOK_URL` as a Secret. For Discord: Server Settings -> Integrations -> Webhooks ->
New Webhook -> Copy URL. Slack incoming webhooks also work. Redeploy after configuring variables.
Optional integer thresholds: `ALERT_NEW_TRIALS_PER_DAY` (25), `ALERT_TRIAL_MINUTES_PER_DAY` (300), and
`ALERT_BLOCKED_TRIALS_PER_DAY` (5). Values clamp to 1..100000; invalid values use defaults. Reaching any
threshold sends an alert and logs only the five numeric aggregates (new members, blocked trials, trial/paid/guest
voice minutes). Paid and guest minutes do not trigger alerts. Webhook delivery times out after five seconds.
The uncached response includes `alert`, `reasons`, `report`, and `delivery` (`not_needed` below thresholds;
otherwise `sent`, `not_configured`, or `failed`). No live webhook or cron execution has been verified locally.


## Web Analytics (D-087)

Vercel dashboard → project → **Analytics** → **Enable** (done by the owner on 2026-12-13). The app already renders
`<Analytics />`; the next deploy after enabling adds Vercel's analytics routes. If the dashboard stays empty or
`script.js` returns 404, redeploy (Vercel's troubleshooting guide: the tracking code was deployed before enabling).
Check it works: open the site, and the browser's Network tab shows a request ending in `/view` on each page.

## Contact form (D-091) (You, about 10 minutes)

The Contact page shows a form once these are set; until then it shows the email button. Each message is emailed to
support@inspectalk.app (forwarded by ImprovMX) with the visitor's address as Reply-To.

1. Create a free account at resend.com (the free plan covers 3,000 emails a month, 100 a day).
2. Resend -> **Domains** -> **Add domain** -> `inspectalk.app`. Add the DNS records Resend shows at your domain
   registrar. They sit beside the ImprovMX MX records and don't replace them; wait until Resend shows Verified.
3. Resend -> **API Keys** -> **Create** with "Sending access" only. Copy it.
4. Vercel -> Settings -> Environment Variables (Production and Preview):
   - `RESEND_API_KEY` = the key (mark as Sensitive)
   - `CONTACT_FROM_EMAIL` = `Inspectalk contact <contact@inspectalk.app>`
5. Redeploy (Deployments -> latest -> Redeploy), because the Contact page reads these when it is built.
6. Send yourself a test message from /contact and check it arrives in the support inbox.
