# SiteScribe

Conversational property inspections. Avery, a live Napster Omniagent, works through residential
move-in and move-out inspections with the property manager by voice. She performs real application actions
(selecting rooms, recording structured findings) through Edge MCP tools.

> **Phase 1 = technical foundation.** A minimal test interface; the property (Westbrook Residence) is fictional.

## Prerequisites

- Node.js ≥ 20.9 (developed on 26.13.1 LTS) and npm
- A Napster API key ([dashboard](https://napster-api.napster.com/admin) → Keys)
- Chrome/Edge 105+, Safari 16+ or Firefox 121+ with a microphone; `localhost` or HTTPS

## Setup

```powershell
npm install
Copy-Item .env.example .env.local   # then edit .env.local yourself — never commit it
```

In `.env.local` set `NAPSTER_API_KEY`. Leave `SITESCRIBE_LIVE_SESSIONS_ENABLED=false` until you want a
billable session.

```powershell
npm run napster:verify-key                      # free read-only check
npm run napster:companions -- "real estate"     # browse stock companions (free)
npm run napster:ensure-agent -- --companion <companionId> --voice marin   # create OR reuse Avery
```

`ensure-agent` writes `.napster/agent.json` (gitignored, IDs only). Re-running it reuses the same agent;
add `--update` to push changed instructions from `src/agent/avery.ts`.

## Phase 2: Supabase (cloud mode)

Without Supabase settings the app runs in **local mode** (no sign-in, state lives only in the tab). To enable
accounts, persistence and live sync:

1. Create a free project at supabase.com.
2. Dashboard → **SQL Editor** → paste and run `supabase/migrations/0001_phase2_persistence.sql`.
3. **Authentication → URL Configuration**: Site URL `http://localhost:3000`; add the redirect URL
   `http://localhost:3000/auth/callback`.
4. Add to `.env.local` (see `.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SECRET_KEY` (scripts only), `SITESCRIBE_IDENTITY_SECRET` (≥ 32 random chars) and
   `SITESCRIBE_DEMO_PASSWORD` (≥ 12 chars).
5. Run `npm run supabase:check`, then `npm run supabase:seed-demo`, then restart `npm run dev`.
6. Recommended: **Authentication → Emails → Magic Link template**. Set the link to
   `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email` so links work in any browser.
   Note that Supabase's built-in email sends only about 2 emails/hour; use the demo account for routine testing.

## Run

```powershell
npm run dev
```

Open http://localhost:3000. Nothing billable happens on load. To talk to Avery, set
`SITESCRIBE_LIVE_SESSIONS_ENABLED=true` in `.env.local`, restart `npm run dev`, then click **Start session**.

Spend guards (per dev-server process): at most `SITESCRIBE_MAX_SESSIONS_PER_PROCESS` sessions (default 15),
5 s between sessions, at most 2 active, and each session is force-ended after
`SITESCRIBE_MAX_SESSION_MINUTES` (default 8).

## Test

```powershell
npm run typecheck
npm test              # Vitest unit + Edge MCP integration (mocked Napster, no credits)
npm run build
npm run check:secrets # key absent from git-visible files and the client bundle
npm run test:e2e      # Playwright, live sessions forced OFF
npm run napster:sessions   # list real sessions + ESTIMATED spend
```

## Deploy

See [docs/DEPLOY.md](docs/DEPLOY.md): Supabase migration 0002, GitHub, Vercel environment variables, Supabase Auth
URLs and the production spend caps. Run `npm run check:repo-secrets` before pushing anywhere public.

## Docs

[Product](docs/PRODUCT.md) · [Architecture](docs/ARCHITECTURE.md) · [Napster integration](docs/NAPSTER-INTEGRATION.md) ·
[Roadmap](docs/ROADMAP.md) · [Decisions](docs/DECISIONS.md) · [Build log](docs/BUILD-LOG.md) ·
[Test plan](docs/TEST-PLAN.md) · [AI usage](docs/AI-USAGE.md)
