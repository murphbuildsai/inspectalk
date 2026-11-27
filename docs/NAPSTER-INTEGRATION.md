# Napster integration — verified details

Verified on 2026-11-26 against the official docs (Napster docs MCP server mirroring developers.napster.com)
and against the installed package sources and type definitions. "Verified (live)" means it was exercised
against the real API during Phase 1.

## Authentication — verified (live)

- Base URL `https://napster-api.napster.com`, header `X-Api-Key: <key>`.
- 401 means an invalid key. 403 `InactiveSubscription` means no credits (the key stays valid).
- Non-destructive check used: `GET /public/companions/napster-stock?pageSize=1`. **Result: HTTP 200, catalog
  totalCount 2540** (`npm run napster:verify-key`).

## Companion — verified (live)

- `GET /public/companions/napster-stock` (query: `search`, `gender`, `ethnicity`, `tags`, `pageIndex`, `pageSize`).
  Items: `id, firstName, lastName, previewUrl, videoLoopUrl, gender, headline, status, versions`.
- Owner selected **Xuemei Ko** (`69a43e91-11c0-46c0-9fdc-7268b94cccf4`, v1, status `completed`) on 2026-11-26.
  No custom avatar was generated.

## Omniagent — verified (live)

- `POST /public/agents` requires `companionId`, `name`, `providerSettings`. We send `voiceId`,
  `providerSettings.{instructions, temperature, turnDetection}` and `tags`.
- `providerSettings.turnDetection` (verified in docs, Agent Configuration, 2026-11-28): `threshold`, `prefix_padding_ms`,
  `silence_duration_ms`. We use 0.5 / 300 / 800 (D-061). `noiseReduction` (`nearField`/`farField`) exists; not used yet.
- Created **`06420d90-a3ad-4d9b-b2cf-7e842420a5c9`** "SiteScribe Avery (Phase 1)", voice `marin`, temperature 0.6.
  The ID is stored in gitignored `.napster/agent.json`.
- Idempotency: `ensure-agent` reads `.napster/agent.json` and checks `GET /public/agents/{id}`, else searches
  `GET /public/agents?search=<name>`, and only then POSTs. Re-run verified: "Reusing agent …".
- `PATCH /public/agents/{id}` (partial update) is used by `--update`.
- Limits: 100 agents per org.

## Sessions (WebRTC) — implemented; live run pending owner test

- Backend: `POST /public/agents/{agentId}/connections` with body
  `{channelType:"webrtc", externalClientId, externalClientProfile, initialSpeech, tags}`.
  Response: `{token, connection:{id}}`. The token expires within seconds and is single-use, so it is minted inside
  the SDK's `getToken` and never cached.
- End from the backend: `DELETE /public/connections/{connectionId}` returns 200. `ConnectionNotFound` means it
  is already closed.
- Limits: connection endpoints are **1 req/s per key** (shared, 429 + `Retry-After`). **5 concurrent WebRTC
  sessions per org** (409 `ConcurrentSessionLimitReached`).
- Invalid config surfaces either as a 400 at connection time or as a `provider_connection_aborted` event after
  connect.

## Web SDK — `@touchcastllc/napster-companion-api@2.0.0`

- ESM build plus the peer `@reduxjs/toolkit@2.15.0`. Stylesheet `@touchcastllc/napster-companion-api/styles`
  (imported in `layout.tsx`). The optional peers `@tensorflow/*` are aliased to an empty module.
- `NapsterCompanionApiSdk.init(getToken, config)`: **`getToken` must be a function** (a string rejects with
  `TOKEN_ERROR`). `init` resolves when the widget is mounted, before the mic prompt and the connection. Commands
  only work after `onAvatarReady(true)`.
- Config used: `layout:{type:"inline", mountContainer:<div>}`, `style:{view:"rectangle", accentColor}`, plus
  callbacks `onSessionStatusChange`, `onAvatarReady`, `onError`, `onDestroy`, `onData`.
- Statuses: `entry, loading, permissionPending, permissionBlocked, permissionDismissed, readyAudio, readyVideo`.
- `destroy()` closes WebRTC, removes the widget and releases the mic. A second `init` before `destroy` rejects
  with `ALREADY_INITIALIZED`. The docs' React pattern defers `init` by a microtask for StrictMode. We instead
  start only on a button click and guard with a controller state machine plus a global singleton.
- If `getToken` fails, `onDestroy` fires **before** `onError` (handled in `AveryController.handleSdkError`).
- **Pause listening / Stop talking (D-053)**, verified from the SDK 2.0.0 type definitions (`NapsterCompanionApiInstance`):
  `muteMic()`, `unmuteMic()`, `isMicMuted`, `stopAvatarTalking()`. We pass `features: { controls: { enabled: false } }`
  (`FeatureConfig.controls`) so the SDK's own overlay buttons don't compete with ours and the paused state can't drift.
  The SDK also offers `features.faceTracking` (camera-based, listens while your mouth moves); not used, since an
  inspector walks the unit with the phone pointed at walls. No wake-word API exists. Live behaviour not yet verified.
  **Phase 5 (D-054):** the SDK's own controls are back on (they include its mic button, and every live test before
  D-053 used them). Our Pause listening button mirrors `isMicMuted` by polling it every second while live.
- **Ending a session from the backend** (verified in the docs, "Session Configuration → Ending a session"):
  `DELETE /public/connections/{connectionId}` returns 200 and the session closes with `closeReason:
  "connection_aborted"`; `ConnectionNotFound` means it was already closed. The connection request has no
  max-duration field, so the time limit is ours (D-055).

## Edge MCP — `@napster-corp/edge-mcp@0.3.0`

- `import "@napster-corp/edge-mcp"` polyfills `document.modelContext` (WebMCP) and installs the resource
  extension. It is a no-op outside the browser. Ambient `Document.modelContext` types ship with the package.
- Tools: standard `document.modelContext.registerTool({name, title, description, inputSchema, annotations, execute}, {signal})`.
  The result uses the MCP shape `{content:[{type:"text", text}]}`. Consumer side: `getTools()` returns
  `inputSchema` as a JSON **string**, and `executeTool(tool, argsJson)` resolves with a JSON string.
- Resources: `registerResource({uri, name, description, mimeType, get, subscribe})`. Consecutive identical
  pushes are filtered.
- **How the agent gets them** (verified in the SDK 2.0.0 source): the SDK's Edge MCP bridge waits up to 1.5 s
  for `document.modelContext`, reads `getTools()`, and once the session is ready sends
  `set_settings.inline_functions` (each tool becomes `{id:name, flow:"implicit", data:{name, description, parameters}}`).
  `destructiveHint` / `untrustedContentHint` add confirmation text to the description. It re-sends on
  `toolchange`. Resource updates are relayed as system messages
  (`"Website state update — state://inspection: {...}"`, `trigger_response:false`). Function calls from the model
  are dispatched to `executeTool` in the page.
- **Registration order**: tools are registered on page mount and again (idempotently) in `beforeInit`, before
  `NapsterCompanionApiSdk.init`.
- **Tool names**: we use `inspection_select_room`, `inspection_record_finding`, `inspection_get_state` (10 tools now; see ARCHITECTURE). The docs
  show `namespace.verb` names, but the SDK forwards names to the realtime model unchanged, and realtime function
  names are conventionally `^[a-zA-Z0-9_-]{1,64}$`. Underscores are the lower-risk choice (see DECISIONS D-005).

## Memory — `externalClientId`

- Must match `^[A-Za-z0-9_-]{1,32}$`. Memory is scoped to the **companion + externalClientId** pair.
- Phase 1: a single dedicated test identity `sitescribe-test-inspector-01`, chosen server-side only.
- Phase 2+: `deriveExternalClientId(authUserId, secret)` = `u_` + 30 chars of the HMAC-SHA256 base64url (32 chars).
  It is stable and unique per user, non-reversible, and never client-supplied.
- `externalClientId`, `externalClientProfile` and `tags` are also included in tool-call `metadata` for
  server-side tools. That doesn't apply to our browser (Edge MCP) tools.
- Live recall test (2026-11-26): **failed.** The name was given in session f24a8762; session 155b0f7c, created 3 s after
  it closed, did not recall it. Same companion and externalClientId were verified via `GET /public/sessions/{id}`. No
  `memory` toolType calls were recorded. Timing of memory availability is undocumented; retest with a longer gap.
- Retest (run 2): session 04fcf0a0, about 9.5 min later, opened with "Hello Billy". **Recall works.** Memory is
  evidently not available immediately after close (exact delay unknown), so don't rely on it for back-to-back sessions.
  Keep structured data (such as the inspector's name in Phase 2) in our own store and pass it via `externalClientProfile`.
- Resource relay detail (verified live): updates arrive as `system` messages
  (`Website state update — <uri>: <json>`) sent with `delay:true`, and **the model often replies to them**. So pushes
  that echo the agent's own action cause duplicate replies (D-015).
- Session records expose `cost` (USD, finalized on close), `startedAt`/`closedAt`, `externalClientId`, and
  `/items` with tool calls. Verified live.

## Supabase Realtime note (Phase 2, verified live)

With `@supabase/ssr`'s browser client the session is loaded lazily from cookies. Realtime `postgres_changes`
subscriptions joined before the session loads use the anon key, and RLS then silently drops every event even
though the channel reports `SUBSCRIBED`. Always call `auth.getSession()` and then `realtime.setAuth(access_token)`
before subscribing (`src/components/use-live-sync.ts`).

## Pricing / spend

The docs publish no per-minute price. The quickstart says $6 of free credit is "roughly 100 minutes", which
implies **≈ $0.06/min (estimate)**. Free calls: catalog, agent create/patch/get/list, sessions list.
Billable: session minutes. `npm run napster:sessions` lists real sessions and prints an **estimate** only.
