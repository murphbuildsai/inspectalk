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

## State and persistence

Phase 1 keeps inspection state **in memory in the browser tab** (it resets on reload). `Inspection.version`
and deterministic IDs prepare for Phase 2 Supabase persistence (optimistic concurrency, server-authoritative
writes). Conversational memory (Napster `externalClientId`) is **not** the inspection record.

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

## Required before public deployment (not done in Phase 1)

1. **Real authentication** (e.g. Supabase Auth) on `/api/napster/session`. Remove the localhost-only gate only
   after auth exists.
2. **Per-user memory identity**: `deriveExternalClientId(authUserId, SITESCRIBE_IDENTITY_SECRET)` (HMAC, 32 chars),
   never client-supplied.
3. **Durable rate limiting and quotas** (per user and per IP, daily minutes budget) in a shared store
   (Upstash/Redis or Supabase). The in-memory guard does not work across serverless instances.
4. **Server-side session registry** so the auto-end timer and DELETE survive serverless cold starts. Alternative: a
   scheduled job that ends sessions over budget using `GET /public/sessions` and `DELETE /public/connections/{id}`.
5. Napster **webhooks** (signature-verified) for session-ended accounting.
6. CSP header tuned for the Web SDK's WebRTC/media origins; HTTPS only.
7. Abuse monitoring and an org-wide kill switch (`SITESCRIBE_LIVE_SESSIONS_ENABLED=false`).
8. Privacy notice and recording/transcript retention policy before any real tenant data.
