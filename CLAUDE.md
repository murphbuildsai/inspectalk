# CLAUDE.md — SiteScribe permanent project instructions

SiteScribe is a conversational property-inspection app for the **Napster API Ignite Hackathon 2026**
(official deadline 2026-11-30 23:59 PT; internal deadline 2026-11-30 18:00 ET). Avery, a persistent
Napster Omniagent, performs real application actions through Edge MCP tools ("Conversation-to-Completion").

The human owner controls architecture, creative direction, feature approval and acceptance testing.
Propose; don't decide. Stop at the end of each approved phase.

## Hard rules

1. **Secrets**: `NAPSTER_API_KEY` is server-only. Never use `NEXT_PUBLIC_` for secrets, never log, print,
   echo or return it, never read `.env.local` into the conversation. Ask the owner to edit `.env.local` themselves.
2. **Spend**: Napster credits are limited ($150 total; Phase 1 target ≤ $10). Never start billable sessions
   automatically, on page load, or in automated tests. Ask before creating paid resources (custom avatars,
   digital twins, phone numbers) or exceeding a phase budget.
3. **One engine**: all inspection mutations go through `src/domain/operations.ts` via the store in
   `src/services/inspection-service.ts`. Manual UI and agent tools must call the same functions.
4. **Agent surface is allowlisted**: the only tools Avery can call are listed in `src/edge-mcp/tools/index.ts`.
   Never expose generic navigation, JS eval, database queries or shell execution. Every tool validates its
   arguments with Zod and returns explicit `ok: true|false`.
5. **No invented findings**: findings are always `basis: "reported_by_inspector"`. Avery's instructions
   (`src/agent/avery.ts`) forbid claiming observation, liability or safety certification. Keep them in sync
   with `docs/PRODUCT.md`.
6. **Verify Napster APIs against official docs** (Napster docs MCP / developers.napster.com) before use. Don't
   invent methods. Record verified details in `docs/NAPSTER-INTEGRATION.md`.
7. **Honest reporting**: distinguish mocked tests from live tests. Never mark a live test passed unless it was
   actually performed. Log human decisions and results in `docs/BUILD-LOG.md`.
8. **Fictional data only** during development (Westbrook Residence). No real tenant/property data.

## Stack (pinned)

Next.js 16.4.6 (App Router, Turbopack) · React 19.3.1 · TypeScript 6.0.3 strict · Tailwind 4.3.5 · Zod 4.6.7 ·
`@touchcastllc/napster-companion-api` 2.0.0 (Web SDK) · `@napster-corp/edge-mcp` 0.3.0 · Vitest 5.1.2 ·
Playwright 1.65.1 · Node ≥ 20.9 (dev machine: 26.13.1). See `docs/DECISIONS.md` before changing versions.

## Layout

- `src/domain/` — pure inspection engine (schemas, types, operations, store, Westbrook fixture)
- `src/services/` — client-side singletons wrapping the engine
- `src/edge-mcp/` — WebMCP registration: one file per tool in `tools/`, registrar `tools/index.ts`, `resources.ts`
- `src/napster/` — browser Web SDK session controller
- `src/server/` — server-only: Napster client, session service, spend/request guards, identity, `inspections/` (server-authoritative persistence)
- `src/lib/supabase/` — Supabase clients (server = user-scoped, RLS applies; browser); `src/proxy.ts` refreshes auth
- `supabase/migrations/` — SQL run in the Supabase SQL editor. Mutations only via SECURITY DEFINER functions that check `auth.uid()`
- **Never mutate the client `inspectionService` singleton during SSR** (it is module-global on the server)
- `src/agent/avery.ts` — Avery's instructions/persona (pushed by `npm run napster:ensure-agent -- --update`)
- `src/app/` — Next.js routes (`/`, `/api/napster/session`, `/api/napster/status`)
- `scripts/napster/` — local admin scripts (key check, catalog, ensure agent, session usage)
- `tests/unit/` (Vitest) · `tests/e2e/` (Playwright, live sessions forced off)

## Commands

`npm run dev` · `npm run build` · `npm run typecheck` · `npm test` · `npm run test:e2e` ·
`npm run check:secrets` (after build) · `npm run napster:verify-key` · `npm run napster:ensure-agent` ·
`npm run napster:sessions`

## Keep docs accurate

Update `docs/` (ARCHITECTURE, NAPSTER-INTEGRATION, DECISIONS, BUILD-LOG, TEST-PLAN) in the same change as the code.
