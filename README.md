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

## Docs

[Product](docs/PRODUCT.md) · [Architecture](docs/ARCHITECTURE.md) · [Napster integration](docs/NAPSTER-INTEGRATION.md) ·
[Roadmap](docs/ROADMAP.md) · [Decisions](docs/DECISIONS.md) · [Build log](docs/BUILD-LOG.md) ·
[Test plan](docs/TEST-PLAN.md) · [AI usage](docs/AI-USAGE.md)
