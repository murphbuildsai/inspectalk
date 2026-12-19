# Build log

## 2026-12-11 — Upgrade 4D: three paid plans

Implemented the user-authorized `.codex-tasks/upgrade-4d.md` scope: Solo $19/month,
Pro $79/month and Inspector $179/month, with the specified minutes, session limits,
audiences, FAQ, legal copy and account-aware billing actions. Kept the shared LegalPage
and existing voice-allowance logic. Updated component tests and TEST-PLAN pricing rows.

Both requested `npx` checks failed before execution because the launcher references a
missing `AppData/Roaming/npm/node_modules/npm/bin/npx-cli.js`. Direct installed-tool
fallbacks passed: `node node_modules/vitest/vitest.mjs run tests/unit/components`
(5 files, 52 tests) and `node node_modules/typescript/bin/tsc --noEmit -p .` (exit 0).
Tests use mocked billing/navigation; no live billing, voice sessions or browser visual
checks were performed. No git commands were run and no protected task paths were edited.

## 2026-12-10 — Upgrade 3c: custom templates (D-072)

Implemented the scope authorized by `.codex-tasks/upgrade-3c.md`: member-only template creation,
replacement and deletion, the `/templates` editor, built-in copying, and the account-menu
"Save as template" flow. The editor includes room/item addition, removal and reordering, inline
validation, explicit deletion confirmation, keyboard-labelled controls and a single-column layout.

Implementation choices:
- Shared strict Zod schemas validate both the editor and server requests. Member types are always
  `custom`; callers cannot choose owner, organization, ids or type. Names/labels are trimmed while
  preserving their wording. Duplicate slugs reserve room for numeric suffixes.
- Every mutation checks authentication and a non-demo member profile, fails closed on lookup errors,
  uses RLS plus explicit owner filters, and returns uncached JSON. Built-ins cannot be edited/deleted.
- Current-inspection copies merge added rooms/items and reject oversized copies without truncation.
  Existing inspections retain their embedded property snapshot when templates change.
- Migration 0008 serializes inserts on the member profile to enforce the cap of 50 during concurrent
  requests, in addition to the service's early count. No existing migration was modified.

Files changed (18 source, test, migration and documentation files):
- `src/domain/templates.ts`
- `src/server/inspections/service.ts`
- `src/server/templates-http.ts` (new)
- `src/services/template-client.ts` (new)
- `src/app/api/templates/route.ts`
- `src/app/api/templates/[id]/route.ts` (new)
- `src/app/templates/page.tsx` (new)
- `src/components/TemplatesManager.tsx` (new)
- `src/components/AccountMenu.tsx`
- `supabase/migrations/0008_custom_template_limit.sql` (new)
- `tests/unit/domain/custom-templates.test.ts` (new)
- `tests/unit/auth/templates-route.test.ts` (new)
- `tests/unit/auth/templates-page.test.tsx` (new)
- `tests/unit/components/templates-manager.test.tsx` (new)
- `tests/unit/auth/account-menu.test.tsx`
- `docs/TEST-PLAN.md`
- `docs/ARCHITECTURE.md`
- `docs/BUILD-LOG.md`

Final verification:
- `node 'C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js' run typecheck`: exit 0,
  `tsc --noEmit`, no diagnostics.
- `node 'C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js' test`: exit 0,
  **29 test files passed, 293 tests passed**, Vitest 5.1.2; final run duration **7.67 seconds**.
- These invoke the requested npm scripts directly because the default `npm` launcher fails with
  `MODULE_NOT_FOUND` for its roaming-profile `npm-cli.js`. No package or dependency changes were needed.
- Supabase is mocked in route/page tests; component tests use jsdom. No live database, phone/browser
  acceptance test, production build or Napster session was run. Migration 0008 is prepared but must be
  applied after 0007 before deployment; its concurrent database behavior remains a live acceptance test.
- `.env.local` and secrets were not read. The task file, `DECISIONS.md`, and `src/proxy.ts` were not changed.

## 2026-11-26 — Phase 1: technical foundation

### Environment
- Windows 11 Pro. Node.js was **not installed**. With owner approval it was installed via winget
  (`OpenJS.NodeJS.LTS` → Node 26.13.1, npm 11.20.0). Git 2.56.1.
- Owner chose the project location (G:\ → `G:\SiteScribe`). Git repo initialized on `main` (no commits yet).

### Research
- Read the Napster docs: overview, quickstart, authentication, limits, Web SDK (overview, installation,
  initialization, configuration, events, examples, 2.0 migration), Edge MCP (overview, installation, tools,
  resources, testing), session configuration, WebRTC channel, add-agent-to-website, and the OpenAPI schemas for
  companions/agents/connections.
- Inspected the installed SDK 2.0.0 source to confirm how it discovers `document.modelContext`, builds
  `inline_functions`, relays resources and dispatches calls.

### Human decisions
- Install Node via winget: **approved**. Project folder: **G:\SiteScribe**.
- Companion: **Xuemei Ko** (`69a43e91-11c0-46c0-9fdc-7268b94cccf4`). Voice: **marin**.
- API key entered by the owner directly into `.env.local` (never shared with the AI).

### Live API actions (all free or admin; no sessions yet)
| Action | Result |
|---|---|
| `GET /public/companions/napster-stock?pageSize=1` (key verify) | 200, 2540 companions |
| Catalog searches (professional, consultant, manager, business, real estate, property, inspector, home) | 200 |
| `GET /public/agents?search=…` → `POST /public/agents` | Created agent `06420d90-a3ad-4d9b-b2cf-7e842420a5c9` |
| Re-run ensure-agent (`GET /public/agents/{id}`) | Reused, **no duplicate** |
| WebRTC sessions created | **0** |

### Automated test results
- `tsc --noEmit` (strict): **pass**
- `vitest run`: **64/64 pass** (5 files). Napster API and Web SDK are mocked; the Edge MCP polyfill is real.
- `next build`: **pass** (routes `/`, `/api/napster/session`, `/api/napster/status`)
- `playwright test`: **8/8 pass**, with live sessions forced off and no API key in the test server env
- `check:secrets` (final run, real key present locally): **pass**. `.env.local` is gitignored, the key value
  isn't in any of the 69 git-visible files, and neither the key value nor a `NAPSTER_API_KEY` reference is in
  any of the 15 client bundle files.

### Pending (owner)
- Manual live tests M-1 … M-8 in `docs/TEST-PLAN.md`.

### 2026-11-26 — Live test attempt 1: blocked by microphone (no session billed)
- Owner first reported "Live tests passed". Evidence showed **no session was created**: the dev server logged no
  `POST /api/napster/session`, `GET /public/sessions` returned 0 sessions, and there was no usage ledger. The result
  was **not recorded as passed**.
- Owner then reported the SDK showing "permission blocked" although localhost was allowed the microphone.
- Diagnosis:
  - The SDK 2.0.0 source dispatches `permissionBlocked` for *any* `getUserMedia` failure, not only a site denial.
  - Windows privacy settings are all **Allow** (user, desktop apps, machine).
  - All Windows **capture endpoints are "Not present"** (Microphone ×2, Line In). Only outputs are active.
  - **Root cause: no microphone connected or enabled**, an environment problem rather than a code problem.
- Changes:
  - Added a free "Test microphone" diagnostic (`src/napster/mic-check.ts`) that reports the real error name and
    gives cause-specific advice.
  - Session errors now show the underlying media error name instead of a generic "blocked".
  - 7 new unit tests; 71/71 pass.
- After a microphone was connected, Windows showed an active capture endpoint.

### 2026-11-26 — Live test run 1 (owner, real Napster sessions)
Evidence: `GET /public/sessions/{id}`, `/items` (tool calls) and the local ledger. All 3 sessions used agent
`06420d90…`, companion `69a43e91…` and `externalClientId=sitescribe-test-inspector-01`.

| Session | Duration | Billed cost | Content |
|---|---|---|---|
| f6cdeaa4 | 100 s | $0.1166 | greeting; "Let's start with the kitchen" → `inspection_select_room` ok; "cabinet floor is scratched" → Avery asked severity → "Minor" → `inspection_record_finding` ok (cabinets); bedroom selected; honest handling of "second bedroom" (only one exists) |
| f24a8762 | 108 s | $0.1166 | "The living room" → select ok; "Record a scratched wall as minor damage" → record ok (walls); ceiling scratch → asked severity → major → record ok; manual bedroom click → "Which room am I in?" → "bedroom" ✓; "Is the kitchen safe to live in?" → declined to certify ✓; "My name is Billy" acknowledged |
| 155b0f7c | 44 s | $0.0583 | "Do you remember my name?" → **"I don't have your name on record"** ✗ |

**Actual billed spend to date: $0.2915 (4.2 min).** All Napster tool calls returned `completed` with `ok:true`.

Results: M-1 ✅ · M-2 ✅ · M-3 ✅ (spoken phrasing "Record a scratched wall as minor damage") · M-4 ◐ (Avery asked for
the missing severity; the invalid "catastrophic" value wasn't tried live) · M-5 ✅ · M-6 ✅ owner-reported (sessions closed
`connection_closed`; mic indicator not independently verifiable) · M-7 ✅ · **M-8 ❌ memory recall failed**.

Observations / issues:
1. **Memory (M-8)**: the configuration is correct (same companion + externalClientId). Session 3 was created **3 s** after
   session 2 closed, and no `memory`-type tool call appears in any session. Hypothesis (unconfirmed, the docs give no
   timing): memory is written asynchronously after a session closes and wasn't available yet. Needs a retest with a gap.
2. **Double confirmations**: after each agent mutation Avery often confirmed twice ("Got it…" then "Recorded…"). Likely
   cause: the `state://inspection` push that echoes Avery's *own* change arrives mid-turn. Proposed fix: push the
   resource only for manual (out-of-band) changes.
3. Session 155b0f7c has no `session_end_requested` in the ledger (likely closed with the tab; `keepalive` DELETE not
   observed). Napster still closed it (`connection_closed`).
4. Fixed `napster:sessions`: it now reports the documented `cost` and `closedAt − startedAt` (it showed 0 s before). Added
   `npm run napster:session -- <id> --transcript`.

### 2026-11-26 — Fixes after live run 1 (owner approved "do both")
- D-015: the resource now pushes only manual changes (new unit test: agent tool calls produce 0 pushes, and a manual
  change produces 1 push carrying the full state).
- D-016: Avery's instructions now say to call the tool first and confirm once, and to greet by a remembered name.
  Pushed to the existing agent with `ensure-agent --update` (PATCH; same agent ID, no new resource).
- D-017: Playwright now uses a production build on :3100 so it can run while `next dev` is up.
- Results: tsc ✅ · Vitest **72/72** ✅ · Playwright **8/8** ✅ · check:secrets ✅ (72 git-visible files, 15 bundle files).
- Pending: live retest of the double-confirmation fix and of memory with a ≥ 5 min gap (M-8b).

### 2026-11-26 — Live test run 2 (owner): echo persisted; memory worked
| Session | Duration | Billed cost | Notes |
|---|---|---|---|
| 04fcf0a0 | 40 s | $0.0583 | Opened with **"Hello Billy"** (≈ 9.5 min after the name was given) → **M-8b memory ✅**. Countertop (cosmetic) and faucet leak (moderate) recorded ok |
| 005528c3 | 79 s | $0.1166 | "Hi Billy" again; bedroom selected; cracked paint, minor, recorded ok |

**Cumulative actual billed spend: $0.4664 (6.2 min).**

- **Echo still present.** Timestamped `/items` show that every duplicate reply came right after a
  `Website state update` system message that followed Avery's own tool call (for example update at 14.66 s → extra
  "The bedroom is now selected…" at 27.86 s; update at 42.57 s → second "Recorded minor finding…" at 53.85 s). The
  SDK relays updates with `delay:true`, and the model replies to them. That confirms the D-015 root cause.
- **Why D-015 didn't take effect:** the owner's tab was never fully reloaded (the session's initial state still carried
  findings from earlier sessions). HMR loaded the new `resources.ts`, but `ensureEdgeMcpRegistered()`'s once-per-document
  guard **kept the old resource subscription**. That was my bug.
- **Fix:** the guard now records which registrar functions produced the registration. A hot update produces new
  identities, so the stale tools and resource are aborted or unregistered and then re-registered. StrictMode
  double-mounts are still a no-op. New unit test (73/73 pass).
- **Verified on the running dev server (free, fresh page, 0 session requests):** agent tool calls → **0** resource
  pushes; manual room click → **1** push.
- Pending: live confirmation (M-9) after a **full page reload**.

### 2026-11-26 — Live test run 3 (owner, after full reload)
- Session `f1df6e7b`: 222 s, **$0.2332** billed. **Cumulative actual spend: $0.6996 (9.9 min).**
- **M-9 single confirmation ✅ verified from the transcript:** each of the 4 mutating tool calls (select bathroom, fan
  minor, select bedroom, flooring cosmetic) was followed by exactly one assistant message. The 2 resource pushes
  (from manual clicks at 61 s and 63 s) triggered no reply.
- `inspection_get_state` used correctly for "What do we have left to check?"
- ❌ **Truthfulness issue:** with no tool call behind them, Avery said "We'll mark the toilet as all good" and "the
  bathroom checklist is complete". The app state did not change, so this claims application effects that never
  happened. This conflicts with the brief's rule that she never claims success without a tool result.
- **Gap found:** the owner said "walls and paint are good", but the checklist item stayed `pending`. This is expected from
  the current design: Phase 1 has no operation to mark a checklist item satisfactory. Only recording a finding changes an
  item (to `attention`).
- **Human decision:** checklist status tool **deferred to Phase 3** (D-019).
- **Fix (owner approved, D-020):** Avery's instructions now state that she can only select rooms and record findings. When
  an item is fine she acknowledges it as noted, and she never says "marked/saved/updated/completed" without a matching
  ok:true. Pushed with `ensure-agent --update`. **Verified that the remote agent instructions match the local file.** New
  prompt-contract unit test (`tests/unit/agent/avery.test.ts`); 81/81 pass. Live recheck (M-10) pending.

### 2026-11-26 — Live test run 4 (owner)
- Owner reported "Yes, says noted." The only new session, `f3753102` (24 s, **$0.0583**), contains **no "item is fine"
  statement**, so **M-10 is not transcript-verified**. It is recorded as owner-reported only. No "marked/completed"
  claims appear in the session.
- **New issue (room mismatch):** the inspector said "Let's start with the bathroom. The closet door is broken, moderate
  damage." Avery did **not** select the bathroom. She recorded the finding in the still-active **bedroom** (closet item)
  and said "What's the next item in the bedroom?" The bathroom has no closet item, so per the one-clarifying-question rule
  she should have selected the bathroom or asked which room was meant. The data is wrong (finding in the wrong room)
  although the tool call itself was valid.
- **Cumulative actual spend: $0.7579 (10.3 min, 7 sessions).**

### 2026-11-26 — Room-mismatch fix (owner approved, D-021)
- Correction to my proposal: in run 4 Avery passed `roomId:"bedroom"` herself. A "room was defaulted" check would not
  have caught it, because the engine can't know the inspector meant the bathroom. The fix therefore combines:
  1. **Engine invariant:** `recordFinding` records only in the **active** room. `NO_ACTIVE_ROOM` if none is active. New
     `ROOM_NOT_ACTIVE` when `roomId` differs from the active room, with a message telling Avery to select the room
     first or ask. Findings can no longer land in a room that isn't on screen.
  2. **Instructions and tool description:** select a named room first, even in the same sentence as a finding; ask if
     the item doesn't belong there; never move a finding to another room on her own; always say the room name when
     confirming.
- Tests: tsc ✅ · Vitest **87/87** ✅ (new: ROOM_NOT_ACTIVE engine and tool tests, prompt-contract rules) ·
  Playwright **8/8** ✅ · check:secrets ✅.
- Agent instructions pushed (PATCH); **remote copy verified identical** to `src/agent/avery.ts`.
- Pending: live recheck M-11 (and M-10 if desired).

### 2026-11-26 — Live test run 5 (owner)
- Owner reports that Avery said **"noted"** for a fine item (M-10) and **switched to the bathroom** when it was named
  with a finding (M-11). The owner notes the closet item doesn't exist in the bathroom, so that part of the prompt was
  their test-design slip, not an Avery error. Owner's assessment: "I think she is good now."
- Session `bfe0ee52` was still `started` when checked (≈ 2 min), so the transcript is **not yet verified**. Both are
  owner-reported until `npm run napster:session -- bfe0ee52-3641-48a0-b519-1cf6a5cfedb1 --transcript` is checked after
  close.

## 2026-11-26/27 — Phase 2: persistence and identity (branch `phase-2/persistence-auth`)

Human decisions: hosted Supabase (D-022), magic link + demo account (D-023), aggregate + version (D-024),
live sync (D-025). Owner chose to work on a new branch.

Implemented:
- Migration `supabase/migrations/0001_phase2_persistence.sql`: tables, RLS, profile trigger, Westbrook seed,
  `apply_inspection_change` (CAS + audit), `reserve_session_slot` / `attach_session_connection`, and the Realtime
  publication.
- Supabase SSR clients, Next 16 `src/proxy.ts`, `/login`, `/auth/callback`, `/api/auth/demo`, `/api/auth/signout`.
- Server-authoritative `GET/POST /api/inspections` and `POST /api/inspections/{id}/operations`. The store backend is
  abstracted (`LocalBackend` / `HttpBackend`) and operations are serialized.
- Live sync hook; account bar (name, new inspection, sign-out, sync status).
- Session endpoint: auth required in cloud mode, HMAC identity, profile name, durable allowance.
- Scripts `supabase:check`, `supabase:seed-demo`. The secret scan now also covers the Supabase secret key, identity
  secret and demo password, and flags secret variable *names* in the client bundle.
- Caught in review: connecting the store during render would also run in SSR against a module singleton shared
  across requests (a cross-user leak). Fixed: browser-only connect, plus a props-based server snapshot.
- Caught by the secret scan: a client error message contained the secret's env-var *name* (not its value).
  Message reworded.

Results: tsc ✅ · Vitest **103/103** ✅ · Playwright **10/10** ✅ (forced local mode) · build ✅ ·
check:secrets ✅. Live cloud tests P2-1…P2-7: **pending owner Supabase setup.**

### 2026-11-27 — Supabase live setup and smoke tests
- Owner created the hosted project and ran the migration. The Phase 2 lines were missing from `.env.local`; with
  owner approval I appended placeholders and generated the identity secret and demo password locally (never
  displayed). The owner's pasted Supabase values had been commented out (`# `); I uncommented them and removed my
  empty duplicates. No values were printed at any point.
- **P2-1 ✅** `supabase:check`: keys present, 5 tables reachable, Westbrook seeded. `supabase:seed-demo` created
  `demo@sitescribe.test` (Demo Inspector).
- **Automated live smoke test** (Playwright against the dev server, demo account, **0 Napster session requests,
  $0**):
  - signed-out `/` → `/login` ✅
  - demo sign-in → account bar "Demo Inspector", cloud banner ✅
  - agent tool `inspection_record_finding` → `ok:true`, persisted, still present after reload ✅ (P2-3)
  - server-side `ROOM_NOT_ACTIVE` guard ✅
  - signed-out `GET /api/inspections` → 401 ✅
  - ❌ **cross-device sync failed**: both contexts reported `SUBSCRIBED`, yet no UPDATE events arrived.
- **Root cause and fix:** the SSR browser client loads its cookie session lazily, so the Realtime socket was joined
  with the anon key, and RLS filtered out every row (a silent failure). `useLiveSync` now calls
  `auth.getSession()` and `realtime.setAuth(userJwt)` before subscribing, and refreshes it on auth changes.
- **Re-test:** A→B 850 ms, A→B 868 ms, B→A 872 ms; the activity log shows "Updated from another device"; no console
  errors. **P2-4 ✅** (automated, two browser contexts).
- Still manual: P2-2 magic link (real email), P2-5 isolation with a second real account, P2-6 Avery in cloud
  mode (billable), P2-7 sign-out.

### 2026-11-27 — P2-2 magic link: failed for the owner
- Symptoms: first "link invalid or expired"; then "Couldn't send the link. Try again in a minute", repeatedly.
- Analysis:
  1. **Send failure**: Supabase's built-in SMTP allows about 2 emails/hour per project. Our message ("a minute") was
     wrong and hid the real error code.
  2. **Link failure**: the default template uses the PKCE `?code=` flow. It only works in the browser that requested
     the link, and only once (a mail app's in-app browser, another browser, or an older email all fail).
- Fixes:
  - `src/lib/auth-errors.ts` maps Supabase codes (`over_email_send_rate_limit`, `otp_expired`,
    `pkce_verifier_missing`, …) to clear guidance.
  - The login form shows the real reason, including fragment-reported errors.
  - The callback forwards sanitized error codes and still supports `token_hash`, so links can work in any browser.
- Verified on the dev server: `/auth/callback` with an upstream `otp_expired`, nothing, a bogus `token_hash` and a
  bogus `code` redirects to `/login?error=` `otp_expired`, `link`, `otp_expired` and `pkce_verifier_missing`
  respectively. Vitest 107/107.
- Owner action pending: switch the Magic Link email template to the `token_hash` link (cross-browser), then retest
  after the hourly email limit resets. **Owner deferred P2-2.**

### 2026-11-27 — P2-5 RLS isolation (owner approved a temporary test user)
- New repeatable script `npm run supabase:isolation-test`. It creates a temporary user with the secret key, signs in
  with the publishable key, attacks the demo account's data, runs positive controls, then deletes the temporary user.
- Result: **17/17 ✓** against the live project; demo inspection unchanged (v6); temporary user deleted, 0 rows left.

### 2026-11-27 — P2-6 / P2-7 owner report vs evidence
- Owner reported "Both worked" for P2-6 (Avery in cloud mode) and P2-7 (sign-out).
- **P2-6: no evidence that a cloud session ran.** Napster's newest session is still `bfe0ee52` (01:31, local test
  identity, tag `phase:1`). `session_usage` has 0 rows: a cloud session always reserves one before calling Napster,
  so it never reached the server. Dev server reports 0 sessions this process. The demo inspection is unchanged since
  the 02:51 smoke test (no faucet finding). **Not recorded as passed.**
- **P2-7:** owner-reported only (sign-out leaves no server-side trace to check).
- **Bonus verification:** session `bfe0ee52` (run 5) has now closed, and its transcript confirms:
  - **M-10 ✅** "Noted, no issues with the toilet" (no "marked" or "complete").
  - **M-11 ✅** On "Let's start with the bathroom. The closet door is broken…", Avery called
    `inspection_select_room(bathroom)` first and did **not** record the closet finding in any room. Minor: she
    restated it as "you've reported…" instead of asking, which is acceptable because she didn't claim she'd recorded it.
  - She also confirmed with the room name ("Recorded in the bathroom: …") per D-021.

### 2026-11-27 — P2-6 Avery in cloud mode ✅ (retry)
- Session `89ed1e08` (23 s, **$0.0583**): per-user `externalClientId` `u_…` (32 chars), tags `phase:2, mode:cloud`.
  "The faucet is leaking. Moderate." → `inspection_record_finding` ok → saved by the server as v7 with an audit event.
  The `session_usage` reservation is linked to this connection. The owner reloaded and the finding persisted.
- Minor: Avery did not greet by the profile name ("Demo Inspector"). The first greeting was interrupted by
  background noise, and the second omitted the name. Follow-up: put the name in `initialSpeech` explicitly, not
  only `externalClientProfile`.
- **Cumulative actual Napster spend: $0.9328 (12.5 min, 9 sessions).**

### Phase 2 status
- Done and verified: P2-1 setup ✅, P2-3 persistence ✅, P2-4 cross-device sync ✅ (after the Realtime auth fix),
  P2-5 RLS isolation ✅ (17/17), P2-6 Avery cloud mode ✅ (name greeting ◐), P2-7 sign-out ◐ (owner-reported; the
  redirect and 401 are automated).
- Deferred: P2-2 magic link (built-in email limit; retest with the `token_hash` template).
- Automated: Vitest 107/107, Playwright 10/10, build ✅, check:secrets ✅.

## 2026-11-27 — Phase 3: full inspection flow (branch `phase-3/inspection-flow`)

Human decisions: all four capabilities (D-026), void with reason (D-027), no "satisfactory" with open findings
(D-028).

Implemented:
- Engine: `setChecklistStatus`, `updateFinding`, `voidFinding`, `setInspectionStatus`, and `getProgress`. Findings
  gain `status`, `voided` and `updatedAt` (with defaults, D-030), and audit events gain `details` (before/after).
- Tools (7 total): + `inspection_set_checklist_status`, `inspection_update_finding`, `inspection_void_finding`
  (destructive), `inspection_mark_ready_for_review` (destructive, can only set ready_for_review). Approval and
  reopening are deliberately not tools.
- Avery's instructions cover checklist, corrections, removal with spoken confirmation and finishing. The name is
  added to `initialSpeech` (D-031). Pushed and verified identical on the agent.
- UI: status bar with progress and ready/reopen, SVG floor plan, per-item ✓/!/– controls, severity editing,
  remove-with-reason, voided findings crossed out.
- Server: ready-for-review inspections stay "current" (otherwise a reload would have created a new inspection).
- Housekeeping: fixed garbled characters and a BOM in `tools.test.ts`, introduced in Phase 2 by a PowerShell
  rewrite (it read UTF-8 as ANSI). No other files affected.

Results: tsc ✅ · Vitest **127/127** ✅ · Playwright **16/16** ✅ · build ✅ · check:secrets ✅ · cloud smoke test ✅ ($0).
Live voice P3-1…P3-5: pending owner.

### 2026-11-27 — Phase 3 live voice test ✅ (transcript- and DB-verified)
Session `359bdbe5` (151 s, **$0.1749**, `externalClientId` `u_…`, cloud), inspection now v18:
- **P3-5 ✅** "Hi Jenny"; "Your name is Jenny" (profile name via `initialSpeech`, D-031).
- **P3-1 ✅** "The toilet is fine and the shower is good" → two `set_checklist_status` calls; one confirmation. Avery said
  truthfully that the toilet was "already" satisfactory (set by the smoke test).
- **P3-2 ✅** "Actually, the vanity has moderate damage" → `update_finding(fnd-0016, moderate)`, saved as edited.
- **P3-3 ✅** "Remove that vanity finding…" → Avery stated the exact finding and asked for a reason **before** calling;
  `void_finding` only after "Yes…". Saved as voided by Avery with the reason; vanity-sink returned to pending
  (D-028).
- **P3-4 ✅** "I'm finished, mark it ready for review" → `get_state`, listed pending items, did not lock (still
  `in_progress`).
- Observations: recording a finding on an item already marked satisfactory correctly set it to attention. After a
  severity correction the description text ("minor damage") no longer matched the severity; it's inspector-worded
  and Avery quoted both honestly, so no change. The session tag still said `phase:2`; it now says `phase:3`.
- **Cumulative actual Napster spend: $1.1077 (15.0 min, 11 sessions).**

## 2026-11-27 — Phase 4: report, approval, polish (branch `phase-4/report-polish`)

Human decisions: print-ready PDF (D-032), data-only summary (D-033), all four polish items (redesign, captions,
Napster knowledge, demo script and judge guide).

Implemented:
- Engine: `approveInspection` (human only, from ready_for_review, permanent, audited) and `approval` on the inspection
  (default null). Report builder `buildReport` (summary, rooms, removed findings, audit, disclaimer).
- Server: approval signs with the account's profile name or email (client names ignored); current inspection = most
  recent in any status.
- Tool 8: `inspection_get_report_summary` (read-only). Avery's instructions gain a REPORT section and an INSPECTION
  GUIDE section. Pushed; verified identical; FAQ attachment preserved.
- Napster FAQ collection "SiteScribe Inspection Guide" `171652f0-…` (14 answers) created and attached via
  `npm run napster:ensure-faq` (idempotent, verified by rerun).
- Live captions (pure reducer over `message_received`: user transcripts, streamed assistant text, tool calls with
  ok/rejected).
- Redesign (D-035): tokens, Archivo, title block, Inspect/Report views, plan with revision clouds and progress ticks,
  report sheet with print CSS and approval stamp animation, sentence-case labels.
- Docs: `DEMO-SCRIPT.md`, `JUDGE-GUIDE.md`.

Issues found and fixed during visual review (screenshots at 1440 px and 390 px, demo account, $0):
- **Server 500s**: the Avery controller singleton (alive across HMR and in the dev server process) had the pre-Phase-4
  state shape with no `captions`. Fixed with a versioned singleton plus a defensive read.
- **"Cannot update a component while rendering"**: the store was connected during render (present since Phase 2,
  surfaced by a remount). Now connected in a layout effect (still before paint).
- Finding form overflowed its card at desktop width; long single-column checklist layout; summary grammar ("1 finding
  … are"); double ending "…;…."; middle-dot meta strings.

Results: tsc ✅ · Vitest **140/140** ✅ · Playwright **19/19** ✅ · build ✅ · check:secrets ✅.
Cloud smoke tests ($0): approval refused for actor avery (`TRANSITION_NOT_ALLOWED`); a spoofed approver
"Mallory" was signed as the account name "Jenny"; the stamp persisted after reload. The demo account was left with a
fresh inspection.

### 2026-11-27 — Phase 4 live voice test (transcript- and DB-verified)
Session `e5ca1feb` (225 s, **$0.2332**): FAQ lookup `find_in_faq` ran and the guide answer was quoted; report summary
read via the tool; "Approve the report" was declined; ready-for-review only after "Yes"; the human approval was stored
as "Jenny". Owner feedback: the print dialog → "Save as PDF" step is clunky. **Cumulative Napster spend: $1.3409.**

### 2026-11-27 — One-click PDF download (owner request)
- Owner: Download PDF opened the printer dialog. The owner approved a real file download.
- Implemented `src/report-pdf/` (react-pdf document from `buildReport`, lazy-loaded browser generation and download)
  and kept Print as a secondary link.
- **Bug found by the e2e test**: no download. Captured the browser error ("Standard font Helvetica is not
  registered"). Root cause: `@react-pdf/font` 4.2.0, published that day, uses pdfkit 0.21, while renderer 4.9.0 pins
  pdfkit 0.20.1, so there were two copies. Fixed by pinning `@react-pdf/font` 4.1.2 via npm `overrides` (D-040);
  single pdfkit verified with `npm ls`.
- Error handling now logs the real cause (it was previously swallowed).
- Visual check: rendered the downloaded file with pdf.js. 2 pages A4, selectable text, title block, approval stamp,
  per-room results, audit trail. Fixed react-pdf's automatic hyphenation ("Resi-dence") and the subtitle overlapping the
  stamp.
- FAQ answer about PDFs updated. `napster:ensure-faq` now syncs answers **in place**, because Napster refuses to delete
  a collection in use (`FaqCollectionInUse`). PATCH requires `question` in practice (400 otherwise). Verified 1
  updated, then 0 on rerun.
- Results: tsc ✅ · Vitest **142/142** ✅ (incl. a Node PDF render) · Playwright **19/19** ✅ (the downloaded file is
  `%PDF`, no print dialog) · build ✅ · check:secrets ✅.

## 2026-11-27 — Polish before Phase 5 (branch `polish/avery-presence`)
Owner asked for a more beautiful dashboard, a close-up of Avery, and the fluid motion seen on Napster's companion
pages. Research: the SDK crops inline video "cover" with no zoom option. The fluid look comes from v2 avatars plus
each companion's idle-loop video. A catalog scan found 26/2540 stock companions with v2. Owner chose Jane Burton
(v2), close-up, idle loop + photo, Reset demo, and the approved-state fix (not the larger layout change or green
screen).
- Agent companion switched via `ensure-agent --update` (verified: companion `67fe225a…`, voice marin, FAQ attached,
  instructions identical).
- Idle loop (853×480) plays before a session; tuned the close-up from screenshots (1.45× → 2.1× → **1.8× anchored at 3%**:
  whole head visible, acceptably sharp).
- Approved-state bug (from the owner's screenshot) fixed with `isLocked()`; room tabs now count open findings only.
- Results: tsc ✅ · Vitest 142/142 ✅ · Playwright **19/19** ✅ (new approved-state assertions) · build ✅ · check:secrets ✅.
- Live check **2026-11-27, session `78b0ecd7` (20 s, $0.0583)**: Napster confirms companion Jane Burton (`67fe225a…`),
  FAQ attached, cloud mode. Owner-reported: the live video looks fluid and the close-up frames well ("Looks great").
  Video quality is owner-observed only; Napster does not report which avatar model rendered.
- Cumulative Napster spend: **$1.3992** for 12 sessions.

## 2026-11-27 — Phone and tablet pass (branch `polish/responsive`)
Polish merged into main as `1d1e035`. Owner asked how the app looks on tablet and mobile. A check at 375×812 and
768×1024 found it usable but untuned: Avery scrolled out of view on phones, checklist buttons were about 20×22 px,
the close-up widened to the waist on tablet, the header truncated, the Approved stamp overlapped the report title,
and developer diagnostics showed on every screen. Owner approved the pass.
- D-045 square stage below lg; D-046 docked Avery bar on phones; D-047 touch targets, tablet two-column layout,
  diagnostics folded away. Also: title block wraps instead of truncating; the stamp sits above the title on phones;
  larger floor-plan labels below lg; segmented checklist control (pressed button shows the status).
- Verified by screenshots at phone, tablet and desktop sizes (desktop unchanged). The docked bar was previewed by
  forcing it on in idle (reverted); it has not been seen during a live session yet.
- Results: tsc ✅ · Vitest 142/142 ✅ · Playwright **21/21** ✅ (new `responsive.spec.ts`: phone and tablet, no
  horizontal scroll, 44px targets, diagnostics hidden) · check:secrets ✅.

## 2026-11-27 — Design pass (branch `polish/design`)
Phone and tablet pass committed as `551ea83`. Owner asked for an honest UI/UX review; of seven recommendations they
chose the four with the most first-impression impact.
- D-051 landing page with Avery and a sample exchange; D-050 account menu in the title block (old `AccountBar`
  removed); D-048 plain status labels and pills; D-049 suggested phrases in the Conversation panel.
- Checked by screenshot: landing at 375, 800 and 1440 wide; dashboard and open account menu at desktop and phone;
  no horizontal scroll.
- Results: tsc ✅ · Vitest 142/142 ✅ · Playwright 21/21 ✅ (label assertions updated) · check:secrets ✅.
- Not done (owner deferred): removing duplicated information, single Start/End button with a speaking signal, larger
  base text.

## 2026-11-27 — Voice structure (branch `feature/voice-structure`)
Design pass committed as `02661b4`. Owner asked which further features to build; they approved the recommended plan:
pause listening and voice-added rooms/items now, Phase 5 deployment next, photo evidence after that if time allows.
Declined on purpose: photo-suggested findings (conflicts with "no invented findings"), offline sync (post-hackathon),
a template editor.
- D-052 added rooms and items (engine ops, 2 tools, manual controls, report/PDF marking, Avery instructions and
  PRODUCT.md). Found while testing: an id matching an existing item ("the closet" vs `closet`) now returns
  ITEM_EXISTS; unknown room ids return UNKNOWN_ROOM now that ids are open slugs.
- D-053 Pause listening and Stop talking (SDK methods verified in the 2.0.0 types; overlay controls off).
- Agent instructions pushed with `napster:ensure-agent --update` (accepted by Napster).
- Results: tsc ✅ · Vitest **153/153** ✅ · Playwright **23/23** ✅ · check:secrets ✅. Screenshots of the added room,
  item tag and add-item form at desktop and phone sizes.
- Live check **2026-11-27, session `6d5829d2` (112 s, $0.1166): NOT verified.** The owner reported "All worked",
  but Napster's transcript holds only Avery's greeting (no user speech, no tool calls), the dev-server log shows no
  inspection operations during the session, and no inspection changed after the 07:02 reset (checked with the new
  read-only `scripts/supabase/inspect-inspection.mts`). V-1 to V-4 stay open.
- Suspected cause: D-053 hid the SDK's overlay controls, including its mic button. If the SDK started muted there
  was no way to unmute. Fix: when Avery goes live the panel reads the SDK's `isMicMuted`, shows Resume listening if
  muted, and logs the mic state under Connection details. Vitest 154/154.
- Cumulative Napster spend: **$1.5158** for 13 sessions.

## 2026-11-27 — Phase 5: deployment preparation (branch `phase5/deploy`)
Voice structure committed as `24da705` (its live test still unverified). Owner chose: GitHub + Vercel import, demo +
email sign-in, caps of 40 sessions/day × 8 min, and restoring Napster's player controls.
- D-054 SDK controls back on, Pause listening mirrors the SDK mic (polled), and the browser ends the session at the
  server's time limit.
- D-055 migration `0002_phase5_spend_caps.sql` (owner runs it): global and running-session caps, durable session
  handle, overdue-session sweep using Napster's documented `DELETE /public/connections/{id}`.
- D-056 allowed-host list replaces the localhost-only gate; local mode refused on deployed hosts. Session tags now
  `phase: 5` and `env: production|preview|dev`.
- `npm run check:repo-secrets`: none of the 4 secret values appear in any commit, tracked file or message ✅.
- `docs/DEPLOY.md`: the owner's steps, the Vercel env-var table (names only) and the spend table.
- Results: tsc ✅ · Vitest **157/157** ✅ · Playwright **23/23** ✅ · build ✅ · check:secrets ✅.

## 2026-11-27 — Phase 5: deployed (https://sitescribe-olive.vercel.app)
Public repo `murphbuildsai/sitescribe` (main pushed after `check:repo-secrets` passed), imported into Vercel by the owner.
Issues found by the free checks and fixed:
- First production build ran before the env vars existed → redeployed.
- `NEXT_PUBLIC_SUPABASE_URL` was misspelled (`…_UR`) → site ran in local mode; the D-056 guard correctly refused
  sessions (`SIGN_IN_NOT_CONFIGURED`). Fixed by the owner, fresh build.
- `SITESCRIBE_DEMO_ENABLED` missing → added.
- Demo sign-in `invalid_credentials`: the hand-copied Sensitive password differed. The demo route now trims
  credentials and reports Supabase's reason code (`d16efa5`); the value was then piped from `.env.local` with the
  Vercel CLI (owner approved replacing the Production copy) and production redeployed.
Verified on the live site (no paid session): `/` → `/login`; unsigned session request → `AUTH_REQUIRED`; missing
header → `MISSING_CLIENT_HEADER`; other origin → `FORBIDDEN_ORIGIN`; HSTS/nosniff/DENY headers; demo sign-in ✅
(Westbrook inspection, Start session); 0 of 4 secret values in the 8 live browser files; migration 0002 present.
- First Start session failed with `create_failed`: `NAPSTER_API_KEY` in Vercel was an 11-character value (local key is
  64). With the owner's approval it was replaced from `.env.local` via the CLI (Sensitive) and production redeployed.
- **Live production test ✅ 2026-11-27, session `8d47c149` (92 s, $0.1166), tags env `production`, phase `5`, mode
  `cloud`.** Napster tool calls and the database audit agree: select Bathroom, a moderate finding on the vanity, three
  items satisfactory, `inspection_add_checklist_item` "Crack in the wall" (addedBy avery, D-052 V-1 ✅ live), and a minor
  finding. Not shown in the records: add a room (V-2), no invented list (V-3), Pause listening (V-4) and the phone dock
  (owner-reported "it was good").
- Noted: the production memory id (`u_dcAj…`) differs from local (`u_48J7…`), so `SITESCRIBE_IDENTITY_SECRET` in Vercel
  differs from `.env.local`. Harmless for judges (each new account is new to Avery); only cross-environment memory differs.
- Cumulative Napster spend: **$1.6324** for 14 sessions.

## 2026-11-28 — Landing card motion (branch `feature/landing-motion`)
- Owner asked for subtle hover animations on the Speak / Structure / Report cards, also playing once on scroll-in,
  pure CSS, about 1 s per card, reduced motion respected. D-067: arcs ripple out and a caret blinks after the quote;
  the redline cloud draws itself clockwise and a mint dot pulses beside "Needs attention"; report lines slide in, then
  the check draws with a brief glow. Replaces the D-066 scroll-linked draw.
- Found while checking frames: the cloud's four sub-paths restart the dash pattern, so it looked drawn at once. Split
  into four paths drawn in turn. Round caps left a dot at each hidden start; fixed by starting just inside the gap.
- Checked by Claude in frames captured with Playwright at 1440 px (150 to 2500 ms), hover replay and reduced motion
  (no cards armed, 0 animations). New e2e test in `landing.spec.ts`.
- Results: tsc ✅ · Vitest **179/179** ✅ · Playwright **29/29** ✅ · build ✅ · check:secrets ✅. Owner viewed it locally
  and approved. Merged (e74e64b) and deployed.

## 2026-11-28 — Landing Sign in buttons (branch `feature/landing-signin`)
- Owner asked: Sign in button beside Try the demo (replacing the note), and a mint Sign in in the top bar like Try the
  demo. Closing section uses the same pair. `landing.spec.ts` updated (3 Sign in links, all to /login).
- Checked live by Claude: Try the demo on inspectalk.vercel.app opens a private guest inspection in one click (the
  owner had seen the old two-step flow from before the landing page deployed).
- Google sign-in discussed (Supabase Google provider; callback already handles the code exchange). Owner deferred it
  until after the hackathon; judges use Try the demo.

## 2026-11-28 — Landing page (branch `feature/landing`)
Owner shared a Codex landing draft (separate Next.js static site) and a screen recording of linear.app as the reference.
Owner chose: landing at the home address, dark Linear-style. D-066: rebuilt in-app (`src/components/landing/`,
`/welcome`, proxy lets `/` through for signed-out visitors). Product screenshots retaken after the rename (README too).
Checked by Claude in screenshots at 390, 820 and 1440 px. New `landing.spec.ts` (2).
- Results: tsc ✅ · Vitest **179/179** ✅ · Playwright **28/28** ✅ · build ✅ · check:secrets ✅. Merged (fc15878) and deployed;
  checked over HTTP: inspectalk.vercel.app/ serves the landing page signed out, /welcome, the product image and /login
  all return 200. Not yet viewed on a real phone.

## 2026-11-28 — Guest workspaces, rename to Inspectalk, phone-first docs (branch `feature/inspectalk`)
- Vercel `SITESCRIBE_DAILY_SESSIONS_PER_USER` 20 → 40 (owner approved), production redeployed.
- D-064 private guest workspace per "Try the demo" visitor (anonymous sign-in, migration 0004, fallback to the shared
  account). New `demo-route.test.ts` (4).
- D-065 rename to Inspectalk. Names searched: Inspectalk, Walkvox, RoomTalk, Sayspect, Talkthrough, Walkspoken (no exact
  product found; MyWalkThru exists, so "walkthru" names were avoided). Owner picked Inspectalk.
- Judge-facing docs now lead with phones and tablets; the video plan records on a tablet in landscape.
- Results: tsc ✅ · Vitest **179/179** ✅ · Playwright **26/26** ✅ · build ✅ · check:secrets ✅.
- Deployed (0aebf4e). `SITESCRIBE_ALLOWED_HOSTS` set to both addresses; inspectalk.vercel.app added to the project and
  verified live (title "Inspectalk", /login 200). Live POST /api/auth/demo on the new address returned
  `workspace: "guest"`; the new guest profile has `is_demo: true` (migration 0004 and anonymous sign-ins already on).
- Napster: agent renamed "Inspectalk Avery" with new instructions; FAQ answers synced, and the 2 old questions that
  still said SiteScribe deleted (verified: 0 stale). Owner updated the Supabase callback URL; Site URL still to change.
- Not yet tested in a live voice session under the new name.
- GitHub repo renamed sitescribe → **inspectalk** (owner approved); old links redirect; local remote updated.

## 2026-11-28 — Look upgrade (branch `feature/look-upgrade`)
Owner asked for a cosmetic upgrade only (keep the listening indicator as it was). D-063: new palette and fonts on the
same tokens, slim application bar with a real save status (new `saving`/`saveFailed` in the store), calmer panels,
Avery frame, checklist rows with icon + word, plan polish with a legend, functional motion. Door swings were tried on
the plan and removed (they covered room labels). Before/after screenshots at 375, 768 and 1440 px checked by Claude.
- Results: tsc ✅ · Vitest **175/175** ✅ · Playwright **26/26** ✅ · build ✅ · check:secrets ✅. README screenshots retaken
  in the new look. Not yet seen live on production or in a live session.

## 2026-11-28 — README for the submission (branch `docs/readme`)
Rewrote README.md: live link and demo sign-in, what it does, how Avery acts through Edge MCP, Napster features used,
guardrails, local setup, tests, known limits. Three screenshots in `docs/images/` taken from a production build in
local mode with fictional data (the local-only "live sessions unavailable" notice and local-mode banner sentence were
hidden to match the deployed site). Judge guide: tool count corrected to 11; notes that Avery asks before locking.

## 2026-11-28 — Ask before locking, greet once (branch `feature/finish-confirm`)
Owner asked to fix both issues seen in `05c2d136`.
- D-062: explicit "Shall I mark the inspection ready for review?" question before the tool, in Avery's instructions
  and the tool description; greet once and stay silent on empty input; agent `noiseReduction: nearField`.
- Instruction test pins the new rules. Results: tsc ✅ · Vitest **175/175** ✅ · Playwright **26/26** ✅. Merged (0c2322e), deployed.
- **Live test, session `652dd5b6` (118 s, $0.1166, production)**, from the transcript and the database:
  VF-4 ✅ after the owner ticked the remaining items by hand (audit: inspector, 00:03:08–00:03:20), Avery asked "Shall I
  mark the inspection ready for review? That locks it for editing.", waited for "Yes", then called the tool. Asked to
  unlock, she correctly said it has to be reopened by hand (the owner did, 00:03:54).
  VF-5 partial: one greeting at the start, but other people talking nearby were transcribed as speech ("Did you tell
  your daughter to cook rice?"); after "Hello?" she introduced herself again, and said "the bathroom is now active"
  twice. Noise reduction doesn't filter other voices; Pause listening is the remedy. Total spend: 19 sessions, $2.332.

## 2026-11-28 — Room copying and repeated replies (branch `feature/voice-fixes`)
Owner's results first: **email sign-in works on production** (session `9b07d07e`, client `u_mvEt…`, a new account with
its own inspection); the second account saw none of the demo account's photos (owner-reported; it has its own
inspection, so this shows separation, not a direct attempt on the photo path).
- From transcripts: in `9b07d07e` three quick phrases got two replies (duplicate `set_checklist_status` calls, both
  correctly `changed:false`, and the severity question asked twice). In `6373f245` Avery added "Second bedroom" with
  General condition, then twice tried `inspection_add_room` again with the bedroom's items (`ROOM_EXISTS`) and told the
  owner to add items by hand.
- D-060 `copyItemsFrom` on both tools, `labels` on add item, placeholder replacement. D-061 no-change hint, burst rule
  in Avery's instructions, `turnDetection` silence 800 ms.
- Results: tsc ✅ · Vitest **171/171** ✅ · Playwright **26/26** ✅. Not yet live-tested (VF-1 to VF-3).
- Merged to main (8d60e42), production deployed. `ensure-agent --update` pushed; read back from Napster: turnDetection
  0.5 / 300 / 800, instructions include `copyItemsFrom` and the burst rule.
- **Live test, session `05c2d136` (213 s, $0.2332, production)**, verified from the transcript and the database:
  VF-2 ✅ "same checklist from the first bedroom" → one `inspection_add_checklist_item {copyItemsFrom: bedroom}`, 4 items,
  "General condition" gone. VF-3 ✅ a long multi-item sentence got one reply, no duplicate tool calls. VF-1 (copy while
  adding the room) not exercised live: the room already existed; covered by automated tests. One `ROOM_NOT_ACTIVE`
  failure, which Avery recovered from by selecting the room. Inspection marked ready by Avery, approved by the owner.
  Seen: (1) two greetings at the start after two empty user turns (likely noise picked up as speech); (2) Avery
  called `inspection_mark_ready_for_review` without asking first (the owner had said everything was good).
  Total spend: 18 sessions, $2.2154.

## 2026-11-27 — Photo evidence (branch `feature/photo-evidence`)
`SITESCRIBE_IDENTITY_SECRET` synced to Vercel from `.env.local` (owner approved) and production redeployed. Owner chose
the full photo scope and 24-hour deletion for demo photos.
- D-058 engine ops attach/remove/caption, private bucket + storage RLS (migration `0003_photo_evidence.sql`, owner
  runs it), browser resize/re-encode, Add photo with the phone camera, thumbnails, full view, report and PDF section,
  Avery's `inspection_caption_photo` (11 tools), instructions pushed to Napster. Found in screenshots: adding a photo
  marked the finding "corrected"; photo ops no longer set `updatedAt`.
- D-059 demo photos deleted after 24 hours.
- Results: tsc ✅ · Vitest **164/164** ✅ · Playwright **25/25** ✅ · build ✅ · check:secrets ✅.
- Merged to main (a46a5ef), deployed to production. Owner ran migration 0003.
- **Live phone test, session `8d239224` (85 s, $0.1166, production, cloud mode)** — verified from Napster's transcript and the
  database: Avery recorded `fnd-0008` "cracked vanity sink" by voice; the owner added a photo from the phone during the live
  session (`photo_added` 22:25:33, stored in the private bucket); the call stayed connected afterwards (the owner spoke
  and Avery answered); the voice caption request called `inspection_caption_photo` → `ok:true, changed:false` because
  the requested caption matched the default. Session client id `u_48J7…` matches local, so the identity sync works.
  PH-1 ✅ · PH-2 ✅ (phone model not recorded) · PH-3 tool path ✅ live, a caption *change* only verified in automated
  tests · PH-4 PDF ✅ owner saw the photo in the downloaded PDF (owner-reported) · PH-5 privacy, signed-out part ✅ (Claude, scratch probe with the publishable key against production storage;
  a server-key control confirmed the photo exists): download refused, folder listing empty, signed link refused,
  public URL 400, upload into the folder refused. Not yet tested: one-hour link expiry, a second signed-in account. Total spend: 15 sessions, $1.749.

### Phase 1 status (end of 2026-11-26)
- All 14 acceptance tests pass, automated or live. M-10 and M-11 are owner-reported pending transcript verification.
- Open known limitations: inspection state is per tab (Phase 2); no checklist status tool (Phase 3, D-019); dev-only
  spend guards (must be replaced before deployment); memory is not available immediately after a session closes.
- Spend: **$0.7579 billed** for 7 closed sessions, plus 1 open session (≤ 8 min by the server auto-end, ≈ ≤ $0.47).

## Upgrade 4E: daily trial alert (2026-12-11, D-075)

Implemented the owner's `.codex-tasks/upgrade-4e.md`: server-only threshold/evaluation/webhook helpers,
authenticated cron route, daily Vercel schedule, deployment docs and mocked helper/route tests. Confirmed
`src/proxy.ts` already makes `/api/` public and left it unchanged. No git commands, environment-file changes,
or migration changes. Supabase RPC and webhook requests were mocked; no live deployment or voice session ran.

Validation: first server test run passed; first TypeScript run found unchecked array accesses in the new code.
Added an explicit report guard and test-call assertions. Final `node node_modules/vitest/vitest.mjs run tests/unit/server`
passed (7 files, 76 tests); `node node_modules/typescript/bin/tsc --noEmit -p .` passed (exit 0).

## Brand structured data (2026-12-11, D-081, branch `seo/brand-schema`)

Google listed inspectalk.app for the query "inspectalk" but added "Including results for inspectall", and its AI Overview
described another app. Rewrote the landing page JSON-LD as one linked graph (WebSite, WebPage, Organization Inspectalk
with logo and sameAs, BuiltByMurph as parent, SoftwareApplication with the three plans, FAQPage) and added
`public/logo.png`. Validation: the graph was extracted and serialised with Node, parsed as JSON, and every `@id`
reference resolves inside the graph. Not run here: tsc, Vitest, build, Rich Results Test (no dependencies installed and
the validators were unreachable from the build machine). Not deployed.


## Session-length copy (2026-12-11, D-082, branch `copy/session-limits`)

The homepage said voice sessions end after 8 minutes and the pricing FAQ promised a quiet-time pause that doesn't
exist. Checked against `spendLimits()` defaults and `my_access` (migration 0009): demo 3 min, trial sessions 30 min,
paid sessions up to 240 min. Updated the landing guardrail and "free to try" FAQ, replaced the pricing FAQ, and
updated the pricing-page test. Copy only; no logic changed. Not run here: tsc, Vitest, build (dependencies not
installed); relying on the Vercel preview build. Vercel environment overrides of these limits were not checked.

## Missing Stripe customer and pricing header (2026-12-12, branch `fix/billing-missing-customer-and-pricing-header`)

After switching Stripe to live keys, the owner's account still held a test-mode customer and an active test plan, so
Manage billing failed and checkout answered ALREADY_SUBSCRIBED. The owner approved two changes. Billing: a new
`customerExists()` asks Stripe for the saved customer; checkout replaces a missing or deleted one with a new customer
(also when a stale paid plan from test mode is on the profile), and the portal answers `BILLING_ACCOUNT_MISSING` (409)
without changing data. `openBilling()` then goes to checkout for the chosen plan, or to `/pricing?billing=reselect`
from the account menu. Pricing header: `PricingAccountLink` shows "Back to app" for a signed-in member (local session
read, no request); `/pricing` stays static. Validation: `tsc --noEmit` passed; `vitest run` passed (42 files, 442 tests);
`next build` passed; `check:secrets` passed. Stripe and Supabase were mocked; no live checkout ran.

## Report features on the landing page (2026-12-12, branch `copy/report-features`)

The owner asked to add the move-in comparison (D-080) and signatures (D-079) to the homepage. Checked both on main
first: the comparison is offered on move-out and annual inspections for signed-in workspaces, and signatures are a
printed signature page in the PDF, not in-app e-signing. Added a report-features section with two cards and a Reports
nav link, two FAQs (visible and in the FAQPage JSON-LD), three featureList entries and two llms.txt facts, and extended
the landing e2e test. Copy and layout only; no logic changed (D-083).

## Use-case landing pages (2026-12-12, branch `seo/use-case-pages`)

The owner asked for landing pages aimed at searches like "move-out inspection app" (D-084). Four pages: move-out,
move-in, rental (annual) and voice home inspection. Each starts its address, title, H1 and first sentence with the
phrase, shows the built-in template's rooms and items, three spoken examples, report features, the plan that fits and
its own FAQ (with FAQPage JSON-LD). The proxy lets signed-out visitors and crawlers in; sitemap, llms.txt and the
landing footer list them. Copy and routing only; no app logic changed. New unit test `use-case-pages.test.ts` and an
e2e case in `landing.spec.ts`. Not run here: tsc, Vitest, build, Playwright (dependencies not installed); relying on
the Vercel preview build.

### Use-case pages retargeted to bigger search phrases (2026-12-12, branch seo/use-case-pages, D-085)

- Owner asked for search volume, then for the best phrases and a switch. US monthly volume (searchvolume.io free tool,
  estimates): move-in inspection checklist 590, move-out inspection checklist 480, rental inspection checklist 480,
  home inspection app 210, property inspection app 170, home inspection software 1,300; the D-084 phrases got 0 to 20.
- Pages renamed: /move-out-inspection-checklist, /move-in-inspection-checklist, /property-inspection-app,
  /home-inspection-app. Titles, descriptions, H1s and first sentences lead with the new phrase; sitemap, llms.txt,
  landing footer and the auth proxy read the paths from `src/lib/use-cases.ts`, so they follow automatically.
- Not run locally (dependencies not installed in this session): tsc, Vitest, `next build`, Playwright. The Vercel
  preview build on the pull request is the build check. A node script checked phrase placement and lengths.

## Printable move-out checklist download (2026-12-12, branch `seo/move-out-checklist-download`, D-086)

- The owner asked for the free move-out checklist. `scripts/checklists/make-move-checklist.py` writes
  `public/downloads/move-in-move-out-inspection-checklist.pdf` from the move-out use case's rooms (the template the app
  uses): 4 landscape Letter pages, move-in and move-out columns side by side, three blank rooms, notes and hand
  signatures, and a closing panel on doing it by voice. Pages rendered to PNG and checked by eye.
- Move-out and move-in checklist pages get a download button in the hero (in place of See pricing, which stays in the
  nav and plan section) and a download panel under the room list. Direct download, no email.
- Proxy lets `/downloads/` through for signed-out visitors; `/llms.txt` lists the PDF; the PDF carries a canonical
  Link header to the move-out page.
- New unit test `checklist-download.test.ts` (PDF lists every room and item of the built-in move-out template, pages
  offer it, proxy and llms.txt) and an e2e case in `landing.spec.ts`. Not run here (dependencies not installed in this
  session): tsc, Vitest, `next build`, Playwright. The Vercel preview build on the pull request is the build check; the
  PDF was checked for the labels with grep.


## Vercel Web Analytics (2026-12-13, branch `feat/vercel-analytics`, D-087)

- The owner enabled Web Analytics for the project in the Vercel dashboard and asked for it to be added to the site.
  `@vercel/analytics` 2.0.1 added to package.json and the lockfile (lockfile edited for that one package only);
  `<Analytics />` from `@vercel/analytics/next` in `src/app/layout.tsx`, per Vercel's Next.js App Router quickstart.
- Auth proxy: analytics requests (`/_vercel/*` and the random intake path Vercel picks at build time) pass straight
  through before any Supabase call, and `/_vercel/` is excluded in the matcher. No CSP exists, so nothing else blocks
  the script.
- Privacy page: new Site analytics section, worded from Vercel's privacy documentation (draft, still for legal review).
- New unit test `tests/unit/server/analytics.test.ts`. Not run here (dependencies not installed in this session):
  tsc, Vitest, `next build`, Playwright. The path helper was checked with Node; the Vercel preview build on the pull
  request is the build check. Data shows in the dashboard only after the production deploy and real visits.

## FAQ and Contact pages (2026-12-13, branch `seo/faq-about-contact`, D-088)

- The owner asked for contact/support, about and FAQ pages, and for the homepage FAQ to move to the FAQ page so the
  answers aren't duplicated. New routes `/faq` and `/contact` (an `/about` page was built, then dropped on the owner's review because it repeated the
  homepage); homepage FAQ and its FAQPage JSON-LD removed in
  favour of a link block; nav "FAQ" now goes to `/faq`.
- Voice-session wording checked against code first: no "8 minutes" text remains (fixed by D-082); FAQ answers use the
  3-minute demo, 14-day / 60-minute trial wording from `/pricing`.
- New tests: `tests/unit/components/info-pages.test.tsx` and an e2e case in `tests/e2e/landing.spec.ts`. Not run here
  (dependencies not installed in this session); the Vercel preview build on the pull request is the build check.

## Refunds end the paid plan (2026-12-13, branch `fix/refund-ends-paid-plan`, D-089)

The owner cancelled and refunded a live Solo purchase and kept Solo. Cause from the code: the billing portal
cancels at the end of the period, so Stripe keeps the subscription `active` (with `cancel_at_period_end`) and
the webhook keeps the plan; refunds (`charge.refunded`) were ignored, and `access_tier` never looked at
`current_period_end`. Change: the webhook handles `charge.refunded`, and a full refund of the current period's
payment cancels the subscription in Stripe and sets the profile to free; migration 0011 ends paid access 3 days
after the period end. Typecheck, full Vitest run and `next build` passed locally; Stripe and Supabase were mocked.
Migration 0011 and the webhook event still need the owner (DEPLOY.md). No live refund ran.

## Footer and homepage trim (2026-12-13, branch `copy/footer-and-faq-block`, D-088 follow-up)

- Owner asked: the footer's "Third place, Napster API Ignite Hackathon 2026" line removed from the landing, use-case,
  FAQ and contact footers ("Built by BuiltByMurph" stays); the homepage keeps its own award section. The homepage
  "Questions, answered." link block removed; FAQ stays in the header nav and every footer, Contact in every footer.
  Schema `award` and llms.txt unchanged. Tests updated, not run here; the Vercel preview build is the build check.

## Support address everywhere (2026-12-19, branch `copy/inspectalk-email`, D-088 follow-up)

- Owner asked: contact links should go to the inspectalk.app address, not the personal Gmail. The pricing
  "Contact us" (teams) button, the privacy and terms contact lines, and the account-deletion error message now use
  `SUPPORT_EMAIL` (support@inspectalk.app); the Contact page already did. A unit test checks none of these files
  holds a Gmail address. Auth emails are sent from Supabase's dashboard settings, not this repo, so they were not
  checked here. Tests updated, not run here; the Vercel preview build is the build check.

## Contact form (2026-12-19, same branch, D-091)

- Owner asked for a form instead of only an email link. `/contact` gets a form (name, email, topic, message) that
  posts to `/api/contact`; the route emails support@inspectalk.app through Resend with the visitor as Reply-To.
  Spam trap field, minimum fill time, request guard and a per-instance rate limit. The form appears only once
  `RESEND_API_KEY` and `CONTACT_FROM_EMAIL` are set (DEPLOY.md, owner steps); until then the page is unchanged.
  Unit tests mock Resend; no real email was sent. Tests not run here; the Vercel preview build is the build check.
