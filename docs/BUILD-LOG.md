# Build log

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

### Phase 1 status (end of 2026-11-26)
- All 14 acceptance tests pass, automated or live. M-10 and M-11 are owner-reported pending transcript verification.
- Open known limitations: inspection state is per tab (Phase 2); no checklist status tool (Phase 3, D-019); dev-only
  spend guards (must be replaced before deployment); memory is not available immediately after a session closes.
- Spend: **$0.7579 billed** for 7 closed sessions, plus 1 open session (≤ 8 min by the server auto-end, ≈ ≤ $0.47).
