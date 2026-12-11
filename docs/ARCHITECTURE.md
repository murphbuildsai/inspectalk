# Architecture — Phase 1

## Overview

```
Browser (Next.js client)                                       Server (Next.js route handlers, Node runtime)
┌───────────────────────────────────────────────┐             ┌──────────────────────────────────────────────┐
│ InspectionWorkbench (UI)                      │             │ POST /api/napster/session                    │
│   manual controls ─┐                          │   getToken  │   request-guard (localhost, client header,   │
│                    ▼                          │ ──────────► │     same-origin)                             │
│   inspectionService (InspectionStore)         │             │   session-guard (rate, cap, concurrency)     │
│     └─ domain/operations.ts (pure engine) ◄─┐ │ ◄────────── │   POST napster /public/agents/{id}/connections│
│                    ▲                        │ │  {token}    │   auto-end timer → DELETE /public/connections│
│ Edge MCP (document.modelContext)            │ │             │ DELETE /api/napster/session  (end)           │
│   tools/inspection_* ── execute ────────────┘ │             │ GET /api/napster/status (flags only)         │
│   resource state://inspection (push)          │             └──────────────────────────────────────────────┘
│                    ▲ discovers tools/resources │                                   │ X-Api-Key (server only)
│ Napster Web SDK (AveryController)             │ ◄═══ WebRTC audio/video ═══► Napster Omniagent (Avery)
└───────────────────────────────────────────────┘
```

## Custom template management (Upgrade 3c, D-072)

- `/templates` checks the current user and profile on the server, redirects guests/demo/signed-out users to `/`,
  and renders `TemplatesManager` with built-in and member templates. The account menu also saves the current
  inspection as a template through a named inline form.
- Shared Zod request schemas in `domain/templates.ts` enforce name 1–60, description up to 200, 1–30 rooms,
  room names 1–40, 1–30 items per room, and labels 1–80. Slugs reserve suffix space so duplicate names remain
  unique within the domain's 40-character room and 48-character item id limits. Typed labels are preserved.
- Template POST/PUT/DELETE use `requireUser` plus a member-profile guard. Every response, including errors,
  is JSON with `Cache-Control: no-store`. Built-in ids are read-only. Persistence stays in
  `server/inspections/service.ts`, using the user's Supabase client, explicit owner filters, null organization,
  and migration 0007's RLS. Member templates always have type `custom`.
- POST accepts either editable room/item labels or `{ name, fromCurrentInspection: true }`. The copy uses
  `getOrCreateCurrentInspection`, `propertyOf`, and `withAdditions`; findings and completion state are not copied.
  Oversized inspections receive a validation error instead of losing rooms or items.
- The API checks a 50-template cap. Migration `0008_custom_template_limit.sql` adds a database insert trigger
  that locks the member profile before counting, preventing concurrent creates from exceeding the cap.
  Apply it after 0007 before deployment; it has not been applied or live-tested as part of this change.
- Existing inspections embed their property/rooms, so template edits and deletes never rewrite inspections.
  These template-definition writes do not change the inspection mutation engine or Avery's tool surface.

## Modules

| Module | Responsibility |
|---|---|
| `src/domain/` | Zod schemas (Property, Room, ChecklistItem, Inspection, Finding, Severity, InspectionStatus, AuditEvent), inferred types, **pure deterministic operations** (clock and actor injected), `InspectionStore` (framework-free observable), Westbrook fixture |
| `src/services/inspection-service.ts` | Single client store instance shared by UI and tools |
| `src/edge-mcp/` | WebMCP registration. One descriptor per tool, `tools/index.ts` registrar (the auditable allowlist), `resources.ts`. `ensureEdgeMcpRegistered()` is idempotent per document |
| `src/napster/avery-session.ts` | `AveryController`: Web SDK lifecycle state machine (idle → starting → live → ending → idle/error), duplicate-init protection, cleanup, sanitized errors. The SDK is injected, so it is unit-tested with a mock |
| `src/server/` | `server-only` modules: Napster REST client, session service, guards, identity, usage ledger |
| `src/agent/avery.ts` | Persona and behaviour instructions pushed to the persistent Omniagent |
| `src/components/` | Minimal test UI |
| `scripts/napster/` | Local admin CLI (never reachable from the browser) |

## Agent tool surface (Phase 3, plus additions)

| Tool | Engine op | Annotations |
|---|---|---|
| `inspection_select_room` | `selectRoom` | idempotent |
| `inspection_record_finding` | `recordFinding` | reversible |
| `inspection_set_checklist_status` | `setChecklistStatus` | idempotent |
| `inspection_update_finding` | `updateFinding` | reversible (before/after audited) |
| `inspection_void_finding` | `voidFinding` | **destructive**: the SDK tells the agent to confirm first |
| `inspection_mark_ready_for_review` | `setInspectionStatus` (ready only) | **destructive** |
| `inspection_add_checklist_item` | `addChecklistItem` (active room; one `label`, several `labels`, or `copyItemsFrom` a room; replaces an unused "General condition") | additive, only when the inspector asks |
| `inspection_add_room` | `addRoom` (becomes active; optional `copyItemsFrom`) | additive, only when the inspector asks |
| `inspection_caption_photo` | `captionPhoto` | idempotent; Avery can't add or remove photos |
| `inspection_get_state` | snapshot (+ progress, `added` flags, photo ids and captions) | read-only |
| `inspection_get_report_summary` | `buildReport` summary | read-only |

Withheld: approval, reopening, report details (`setReportDetails`, D-079), hard delete, generic navigation, eval, queries, shell.

**Added rooms and items (D-052).** The property (Westbrook) stays fixed. Rooms and items added during an inspection
are stored in the inspection (`customRooms`, `customItems`, Zod defaults `[]`, so no migration) and merged over the
property by `withAdditions()` in `src/domain/additions.ts`: once in `applyOperation` (so every op sees them) and in
every reader (`getProgress`, `getInspectionSnapshot`, `buildReport`, the workbench). Room ids are now open slugs;
an id that isn't in the inspection is rejected with `UNKNOWN_ROOM`. Only the four base rooms are drawn on the plan.

**Report details (D-079).** `inspection.details` (Zod default, so no migration) holds the inspection date, inspector
name and license, and the signers (tenants and landlord/manager for move-in, move-out and annual; client otherwise).
Set at creation (`POST /api/inspections` `details`) or by the inspector-only `setReportDetails` op until approval;
audited with field names, never values. `buildReport` exposes `details` (date falls back to the start of the
inspection) and the PDF shows them on page 1 plus a signature section before the audit-trail appendix.

**Move-in comparison (D-080).** `inspection.baseline` (Zod default null) is a frozen copy of one of the member's
move-in inspections, built by `baselineSnapshot()` on the server inside `applyInspectionOperation` when the op is
`setBaseline` (browser sends `{ baselineInspectionId }` only). `buildReport` returns `comparison` (per item change and
counts) and tags findings `sinceMoveIn`; the PDF and on-screen report render it after the rooms.

**Photo evidence (D-058).** `src/services/photos.ts` prepares (resize, re-encode, strip EXIF), uploads to the private
`finding-photos` bucket (migration 0003), then records the reference through the engine; if recording fails the file
is deleted. Local mode keeps photos in the tab. Display and the PDF use short-lived signed URLs.

## Data flow: "Record a scratched cabinet door as minor damage"

1. The inspector speaks. The Napster realtime model (server side) decides to call `inspection_record_finding`.
2. The Web SDK's Edge MCP bridge receives the function call over the data channel and runs
   `document.modelContext.executeTool(...)` in the page.
3. The tool's `execute` calls `inspectionService.recordFinding(input, "avery", "agent-tool")`. This is the same
   method the "Record finding" button calls with `"inspector", "manual-ui"`.
4. `operations.recordFinding` validates with Zod and requires the finding to be in the **active** room
   (`NO_ACTIVE_ROOM` / `ROOM_NOT_ACTIVE`, D-021). It then checks the checklist item, applies the duplicate guard, and
   returns a new immutable `Inspection` plus an audit event.
5. The store emits. React (`useSyncExternalStore`) re-renders the findings list, checklist and activity log
   immediately. The `state://inspection` resource pushes **only** when the change came from the manual UI.
   Avery learns about her own changes from the tool result (D-015).
6. The tool returns `{ok:true, result:{findingId,...}}` (or `{ok:false,error,...}`) to Avery, who confirms aloud.

## State and persistence (Phase 2)

Two modes, decided by whether `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are set:

| | Local mode (no Supabase) | Cloud mode (Supabase configured) |
|---|---|---|
| Auth | none | Supabase Auth: magic link + demo account (D-023); `src/proxy.ts` refreshes the session and redirects signed-out pages to `/login` |
| Engine runs | in the tab (`LocalBackend`) | **on the server** (`HttpBackend` → `POST /api/inspections/{id}/operations`) |
| Storage | tab memory | `inspections` row: JSONB aggregate + `version` (D-024) and append-only `audit_events` |
| Cross-device | — | Supabase Realtime on the inspection row (D-025), RLS-filtered |
| Napster memory id | `sitescribe-test-inspector-01` | `u_` + HMAC-SHA256(user id), plus profile name in `externalClientProfile` |
| Spend limit | in-process guard | in-process guard **plus** Postgres `reserve_session_slot()` (per-user daily cap, 5 s interval) |

**Write path (cloud):** `InspectionStore.run()` serializes operations, then `HttpBackend.apply()` sends
`{op, input, actor, expectedVersion}`. The server loads the row (RLS), runs the *same* `applyOperation()` →
`operations.ts`, and persists with `apply_inspection_change()`: compare-and-swap on `version` plus audit events
in one transaction. On a version mismatch it returns `conflict` with the current state; the store adopts it and
retries once. Domain failures and no-op successes write nothing.

**Tables** (`supabase/migrations/0001_phase2_persistence.sql`): `profiles` (auto-created by trigger),
`properties` (Westbrook seeded), `inspections`, `audit_events`, `session_usage`. RLS is on for all of them.
Users can read their own rows and insert their own inspections. There's no direct UPDATE/DELETE on inspections,
no write access to `session_usage`, and mutations go only through `SECURITY DEFINER` functions with a fixed
`search_path` that check `auth.uid()`.

**SSR safety:** the client store is a browser singleton. The server render uses the inspection passed in props
(`useSyncExternalStore` server snapshot) and never mutates the singleton, so there's no cross-request leakage.

**Known trust boundary:** `actor` (`inspector` / `avery`) is asserted by the client. It is a label for the
audit trail, not an authorization control. Authorization is the user's identity plus RLS.

Conversational memory (Napster `externalClientId`) is **not** the inspection record.

## Security model (Phase 1)

- The API key is read only in `src/server/**` and `scripts/**` via `process.env`. `server-only` imports fail the
  build if server modules are pulled into client code. `npm run check:secrets` scans git-visible files and
  `.next/static`.
- The token endpoint returns only `{token, sessionRef, maxMinutes}`. The Napster connection id stays server-side.
- Request guard: localhost host only, required `x-sitescribe-client` header (forces a CORS preflight that we
  never answer), Origin / Sec-Fetch-Site same-origin.
- Spend guard: `SITESCRIBE_LIVE_SESSIONS_ENABLED` must be `"true"`, 5 s minimum interval, per-process cap, ≤ 2 active,
  server-side auto-end after N minutes.
- Errors are sanitized. Only a whitelist of actionable Napster codes is forwarded.
- Agent tools are an explicit allowlist with strict schemas (`additionalProperties: false`). There is no
  eval, query or shell surface.
- Security headers: nosniff, frame DENY, referrer policy, Permissions-Policy (mic and camera for self only).

## Required before public deployment (status at Phase 5)

1. ✅ (Phase 2, 5) **Real authentication** on `/api/napster/session` in cloud mode. Phase 5: the localhost-only gate
   became an allowed-host list (D-056), and local mode is refused on any non-local host.
2. ✅ (Phase 2) **Per-user memory identity** via `deriveExternalClientId` (HMAC, 32 chars), never client-supplied.
3. ◐ (Phase 2, 5) **Durable quotas** in Postgres: per user, plus a global daily cap and a running-sessions cap
   (`reserve_session_slot_v2`, D-055). Not done: a per-IP limit (the global cap bounds the shared demo account).
4. ✅ (Phase 5) **Durable session registry**: the `session_usage` row is the session handle; any instance ends it
   (`end_session_usage`), and overdue sessions are claimed (`claim_overdue_sessions`) and closed with
   `DELETE /public/connections/{id}` (D-055).
5. Napster **webhooks** (signature-verified) for session-ended accounting.
6. ◐ HTTPS only (Vercel). Not done: a CSP header tuned for the Web SDK's WebRTC/media origins.
7. ◐ Kill switch: `SITESCRIBE_LIVE_SESSIONS_ENABLED=false` and redeploy. Not done: abuse monitoring.
8. Privacy notice and recording/transcript retention policy before any real tenant data.

## Daily trial monitoring (D-075)

The daily Vercel cron GET `/api/cron/trial-usage` authenticates a bearer `CRON_SECRET` with an equal-length,
timing-safe comparison before accessing Supabase. It reuses `billingAdminClient()` for the service-role-only
`trial_usage_report()` RPC (separate migration 0010), validates exactly one row with Zod, and checks new-member,
trial-minute and blocked-trial thresholds. Alerts use a five-second webhook request and numeric-only logs.
All responses are uncached. This adds daily trial abuse monitoring; live deployment verification remains pending.
