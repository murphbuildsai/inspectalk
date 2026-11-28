# Inspectalk

**Inspect a rental by talking.** Avery, a live Napster Omniagent, walks a move-in or move-out inspection with you.
You describe what you see; she records it in the app: selecting rooms, logging findings with a severity, ticking the
checklist, adding rooms and items, captioning photos and preparing the report. A person always approves the report.

Built for the Napster API Ignite Hackathon 2026.

**Try it:** https://sitescribe-olive.vercel.app → **Try the demo** (no email needed). It's built for the phone or
tablet in your hand while you walk a unit; a laptop works too. The property, Westbrook Residence, is fictional. [Guide for judges](docs/JUDGE-GUIDE.md).

![Inspectalk on a wide screen: Avery, the floor plan with open findings, the kitchen checklist and findings](docs/images/workbench-desktop.png)

## What it does

You talk the way you'd walk the unit. For example: "Let's start with the kitchen. The faucet leaks at the base."
Avery asks for a severity, records the finding against the right checklist item, and the plan, checklist and findings
update on screen as she works. "The cabinets and countertops are fine" ticks those items. "Add a second bedroom with the
same items as the first" adds the room. "Make that minor" corrects a finding. When everything is checked she asks
before marking the inspection ready for review, which locks it.

On a phone, **Add photo** opens the camera. Photos are stored privately, and Avery can caption them by voice. The
report shows every room, finding, photo and the full audit trail, and downloads as a PDF. You approve it, not Avery.

| On a phone | The report |
|---|---|
| <img src="docs/images/workbench-phone.png" alt="Inspectalk on a phone: large checklist buttons" width="300"> | <img src="docs/images/report.png" alt="Inspection report with findings, a photo and the audit trail" width="430"> |

## How Avery acts in the app

Avery doesn't simulate anything. Every change she makes is a tool call into the same inspection engine the buttons
use.

```
Your voice ──► Napster Omniagent (Avery) ──► Edge MCP tool, e.g. inspection_record_finding
                                                │  validated with Zod, returns ok:true or ok:false
                                                ▼
                                  Inspection engine (src/domain/operations.ts)
                                                │  one engine for voice and manual controls
                                                ▼
                     Supabase (row-level security) ──► the screen, and Avery's live state://inspection resource
```

- **11 allowlisted tools** in `src/edge-mcp/tools/`: 9 that change the inspection (select room, record, update and
  remove findings, set checklist status, add room, add checklist item, caption photo, mark ready for review) and 2
  read-only (state, report summary). There is no generic navigation, script, database or shell access.
- **A live resource**, `state://inspection`, keeps Avery in sync when you change something by hand.
- Every result says `ok: true` or `ok: false`, and Avery is told to claim only what succeeded. A call that changes
  nothing tells her not to announce it again.

## Napster features used

- **Persistent Omniagent** with a v2 stock companion (idle loop before the call, live video during it), the *marin*
  voice, and instructions kept in `src/agent/avery.ts`
- **Web SDK 2** (WebRTC): inline video, mute and unmute, interrupt, and live captions from `message_received`
- **Edge MCP**: the 11 tools above, plus the live `state://inspection` resource
- **Memory** per inspector through `externalClientId` and `externalClientProfile`, so Avery greets you by name
  (`initialSpeech`)
- **FAQ collection**: "What does moderate mean?" is answered from the Inspectalk Inspection Guide
- **Voice tuning**: `turnDetection` (0.8 s silence) and near-field `noiseReduction`
- **Sessions and transcripts API**: used to check every live test against what really happened

## Guardrails

- **Avery never invents findings.** Each finding is recorded as reported by the inspector. She never says she saw
  anything, never certifies safety or code compliance, and never assigns liability.
- **She can't approve.** Only a person approves the report. She asks before removing a finding or locking the
  inspection.
- **The API key stays on the server.** The browser asks a server endpoint for a short-lived connection token. A build
  check confirms no secret is in the client bundle.
- **Spend caps.** Sign-in is required. Production allows 20 sessions per user per day, 40 in total, 3 at once and
  8 minutes each, and only from allowed hosts. Nothing billable starts on page load. The whole build used about $2.33
  of Napster credit.
- **Private data.** Supabase row-level security; inspections change only through database functions that check who is
  signed in. Photos are in a
  private bucket behind one-hour links. Demo photos are deleted after 24 hours.

## Built with

Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind 4, Zod 4, Supabase (Postgres, Auth, Storage),
`@touchcastllc/napster-companion-api` 2.0.0, `@napster-corp/edge-mcp` 0.3.0, Vitest and Playwright. Deployed on Vercel.

## Run it locally

You need Node.js 20.9 or later and a Napster API key.

```powershell
npm install
Copy-Item .env.example .env.local   # then set NAPSTER_API_KEY in .env.local yourself; never commit it
npm run napster:verify-key          # free, read-only
npm run napster:ensure-agent        # creates Avery, or reuses her; add --update to push new instructions
npm run dev                         # http://localhost:3000
```

Without Supabase settings the app runs in **local mode**: no sign-in, and the inspection lives in the browser tab.
Live sessions stay off until you set `SITESCRIBE_LIVE_SESSIONS_ENABLED=true`.

For accounts, saved inspections and photos, create a Supabase project and run the three migrations in
`supabase/migrations/` in order. [docs/DEPLOY.md](docs/DEPLOY.md) has the full steps, the environment variables and the
Vercel setup.

## Tests

```powershell
npm run typecheck
npm test              # 175 unit and integration tests, Napster mocked, no credits
npm run test:e2e      # 26 browser tests against a production build, live sessions forced off
npm run build
npm run check:secrets # no secret in the client bundle
npm run check:repo-secrets
```

Live tests on the deployed site are logged separately, each checked against Napster's transcript and the database:
[test plan](docs/TEST-PLAN.md), [build log](docs/BUILD-LOG.md).

## Known limits

- Other people talking nearby can be heard as you. Use **Pause listening**, or record in a quiet room.
- Avery can't see photos; she only captions them when you ask.
- One fictional property; templates for other properties are future work.

## Docs

[Product](docs/PRODUCT.md) · [Architecture](docs/ARCHITECTURE.md) · [Napster integration](docs/NAPSTER-INTEGRATION.md) ·
[Decisions](docs/DECISIONS.md) · [Build log](docs/BUILD-LOG.md) · [Test plan](docs/TEST-PLAN.md) ·
[Deploy](docs/DEPLOY.md) · [Demo script](docs/DEMO-SCRIPT.md) · [AI usage](docs/AI-USAGE.md)
