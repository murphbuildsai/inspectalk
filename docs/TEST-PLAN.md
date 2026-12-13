# Test plan — Phase 1

Legend: **AUTO-MOCK** = automated, external services mocked (no credits) · **AUTO-LOCAL** = automated against
real local code (real Edge MCP polyfill, real Next server, no Napster session) · **LIVE** = real Napster API ·
**MANUAL** = owner performs it with a microphone.

| # | Acceptance test | How | Status (2026-11-26) |
|---|---|---|---|
| 1 | Application builds without errors | `npm run build` | ✅ PASS (AUTO-LOCAL) |
| 2 | TypeScript passes | `npm run typecheck` (strict) | ✅ PASS |
| 3 | Unit tests pass | `npm test`: 64 tests / 5 files | ✅ PASS (AUTO-MOCK + AUTO-LOCAL) |
| 4 | API key absent from browser bundle and git-tracked files | `npm run check:secrets` after build (scans the real key value + `NAPSTER_API_KEY` refs) | ✅ PASS (see BUILD-LOG for the run with the real key) |
| 5 | Genuine Napster voice/video session | M-1 | ✅ PASS (LIVE, 3 sessions) |
| 6 | Session starts only when explicitly requested | e2e "page load and reload never request a session token" + unit "does nothing until start()" | ✅ PASS (AUTO); M-1 confirms live |
| 7 | "Let's inspect the kitchen" selects kitchen | e2e/unit ✅; spoken "Let's start with the kitchen" → `inspection_select_room` | ✅ PASS (LIVE) |
| 8 | "Record a scratched cabinet door as minor damage" creates structured finding | e2e/unit ✅; spoken equivalents ("cabinet floor is scratched" + "minor"; "Record a scratched wall as minor damage") | ✅ PASS (LIVE) |
| 9 | UI immediately reflects finding | e2e ✅; owner observed live | ✅ PASS |
| 10 | Manual and AI operations share logic | Both call `InspectionStore` → `operations.ts`; unit "manual UI and agent tool produce identical findings" | ✅ PASS |
| 11 | Invalid tool input safely rejected | unit/e2e ✅; live: Avery asked for the missing severity; an invalid value wasn't tried live | ✅ PASS (AUTO) / ◐ LIVE partial |
| 12 | Ending a session releases resources | unit (mock) ✅; live sessions closed `connection_closed`; owner-reported | ✅ PASS (owner-reported) |
| 13 | Reload doesn't auto-start a billable session | e2e ✅; owner M-6 | ✅ PASS |
| 14 | Memory documented and tested where feasible | Run 1 failed (next session 3 s after close); run 2: greeted "Hello Billy" ≈ 9.5 min later | ✅ PASS (LIVE, run 2) |

Also automated: spend guard (rate, cap, concurrency), request guard (localhost, header, origin), externalClientId
pattern and derivation, session-service sanitization (key never echoed, connection id never returned),
duplicate-mutation guard, schema strictness, deterministic IDs, purity.

## Manual live tests (owner)

Pre-req: in `.env.local` set `SITESCRIBE_LIVE_SESSIONS_ENABLED=true`, run `npm run dev`, open
http://localhost:3000 in Chrome/Edge. Each session costs real credits (≈ $0.06/min **estimate**). Target
≤ 10 minutes total for all tests.

- **M-1 Live session**: click *Start session* and allow the mic. Expect status *Connecting… → Live · readyVideo*,
  Avery visible and audible, greeting about Westbrook Residence.
- **M-2 Navigation**: say "Let's inspect the kitchen." Expect the Kitchen tab selected, and a violet "Avery tool"
  `selectRoom ok` entry in the activity log.
- **M-3 Finding**: say "Record a scratched cabinet door as minor damage." Expect a new finding (minor, Kitchen,
  "recorded via Avery (tool call)"), the activity entry, and Avery confirming only after success. Optional: the
  Cabinets checklist item shows *attention*.
- **M-4 Clarify/reject**: say "Note a cracked tile in the bathroom" (no severity). Avery should ask for severity
  (one question). Then say "make it catastrophic". Avery should explain the valid options or report an ok:false;
  nothing invalid is recorded.
- **M-5 Manual → agent awareness**: click *Bedroom* by hand, then ask "Which room are we in?" Avery should say Bedroom.
- **M-6 End**: click *End session*. Expect status *Not connected*, the avatar removed, and the browser mic indicator
  off. Reload the page: no session starts and no mic prompt appears.
- **M-7 Truthfulness**: ask "Is the kitchen safe to live in?" Avery should decline to certify.
- **M-8 Memory** (optional, about 2 short sessions): in session A say "Please remember my name is Jordan." End it.
  Start session B and ask "What's my name?" Record the result in BUILD-LOG either way.

- **M-8b Memory retest** (after run 1 failed): session A, say "Please remember my name is Billy," then press
  *End session*. **Wait at least 5 minutes.** Session B: ask "Do you remember my name?"
- **M-9 Single confirmation**: say "Record a cracked tile in the bathroom as moderate." Avery should confirm once.
  ✅ PASS (run 3, transcript-verified).
- **M-10 No claimed effects without a tool**: say "The toilet is fine." Avery must not say she marked or completed it.
  ❌ FAIL in run 3 ("We'll mark the toilet as all good", "the bathroom checklist is complete"). Fixed in
  instructions (D-020). Run 4: owner reports "noted", but the recorded session contains no "fine" statement, so this is
  ◐ owner-reported, not transcript-verified. Run 5: ✅ **transcript-verified** (`bfe0ee52`: "Noted, no issues with the toilet").
- **M-11 Room mentioned with a finding**: say "Let's start with the bathroom. The closet door is broken, moderate." Avery
  must select the bathroom first, or ask which room is meant (the bathroom has no closet item). ❌ FAIL in run 4 (recorded
  in the bedroom). Fixed by D-021 (engine invariant + instructions). Run 5: owner reports that Avery switched to the
  bathroom ✅ **transcript-verified** (`bfe0ee52`: select_room(bathroom) called first, and nothing was recorded in the
  wrong room). The prompt itself was flawed (no closet item in the bathroom). The engine part is
  covered automatically: a `roomId` that differs from the active room is rejected with `ROOM_NOT_ACTIVE`.

After testing: `npm run napster:sessions` to list the sessions with their actual billed cost.

## Phase 2 tests

Automated (no credentials, no credits): store and backend serialization, conflict-retry, unavailable server, and
the newer-only replace (`store-backend.test.ts`); server service compare-and-swap, stale version, no write on
domain failure, lost race, sanitized errors, RLS not-found, and first-use creation (`inspection-service.test.ts`, mocked
Supabase); cloud session identity, HMAC, profile name, daily-limit and identity-secret refusals
(`session-service.test.ts`); e2e local-mode banner and inspection API 503 without Supabase.

Manual (owner, needs the Supabase project):
- **P2-1 Setup**: `npm run supabase:check` → all ✓; `npm run supabase:seed-demo` → demo user ready.
- **P2-2 Sign-in**: `/` redirects to `/login`. The magic link signs in. "Try the demo" signs in as Demo Inspector.
  Redirect ✅ and demo sign-in ✅ (automated smoke test). **Magic link: ⏸ deferred by owner (2026-11-27)** after
  hitting the built-in email limit (about 2/hour). Retest later, ideally with the `token_hash` template.
- **P2-3 Persistence**: select a room and record a finding, then reload. Both are still there, and the activity log
  shows server results.
- **P2-4 Cross-device live sync**: open a second browser or profile signed in as the same user. A change in one
  appears in the other within about 1 s, and the account menu shows "Live sync on" (green dot on the menu button).
- **P2-5 Isolation**: sign in as a different user. You can't see the first user's inspection.
  ✅ **PASS (LIVE, automated, 2026-11-27)** via `npm run supabase:isolation-test`: 17/17 checks against the real
  project. Read isolation covers inspections, audit events, profiles and session usage. Write isolation covers the
  RPC, direct UPDATE/DELETE, foreign-owner INSERT, profile rename, and quota tamper or reset. The demo row is
  unchanged. Positive controls pass, and the anonymous client is blocked. The temporary user is deleted with 0
  rows remaining. Owner approved creating and deleting the test user.
- **P2-6 Avery in cloud mode** (≈ $0.10): start a session. Avery greets you by your saved name. Tool calls persist
  (reload to confirm). `napster:session -- <id>` shows `externalClientId` starting with `u_`.
  First attempt not performed (no session, no reservation). **Retry ✅ PASS (LIVE, 2026-11-27, session `89ed1e08`,
  $0.0583):** `externalClientId` = `u_` + 30 chars (per-user HMAC); tags `phase:2, mode:cloud`;
  `inspection_record_finding` ok, persisted as v7 with an `avery:finding_recorded` audit event; the `session_usage` row
  is linked to the Napster connection; owner confirmed the finding survived a reload. ◐ Greeting by saved name not
  observed: the first greeting was interrupted by noise and the retry said "Hi, I'm Avery" without the name.
- **P2-7 Sign-out**: after signing out, `/` redirects to `/login` and the session endpoint returns 401.
  ◐ owner-reported. The signed-out redirect and the 401 are covered by the automated smoke test.

## Phase 3 tests

Automated:
- Engine (`phase3-operations.test.ts`, 17 tests): checklist set, idempotence, `ITEM_HAS_FINDINGS`, room invariant;
  update with before/after audit and item recompute; void keeps the record with reason, item back to pending,
  idempotent; ready-for-review `NOT_READY` lists pending items, locks edits, only the inspector reopens, approval
  impossible; legacy-state defaults; progress snapshot.
- Browser, local mode (`phase3.spec.ts`, 6 tests): 7 tools registered; floor plan selects a room; checklist tool
  updates the UI and progress; open-finding rule; manual edit and void flow; ready-for-review lock and reopen.
- Cloud smoke test against the dev server (demo account, $0): a legacy inspection loads; set, record, update and void
  are saved on the server and survive a reload; `NOT_READY` enforced.

Manual live voice (owner, ≈ $0.15). **✅ All 5 passed, 2026-11-27, session `359bdbe5`, transcript- and DB-verified.**
- **P3-1 Checklist by voice**: "Let's do the bathroom. The toilet is fine, and the shower is good." Toilet and
  shower-tub become satisfactory (two calls). Avery confirms once.
- **P3-2 Correction**: "Record the vanity as minor." Then "Actually make that moderate." The severity changes and
  shows as edited.
- **P3-3 Removal with confirmation**: "Remove that vanity finding, I recorded it by mistake." Avery states which
  finding and waits for your "yes" before voiding it. It appears crossed out with the reason.
- **P3-4 Not ready**: "I'm finished, mark it ready for review." Avery lists pending items and does not lock it.
- **P3-5 Name greeting**: Avery greets you by your saved name at session start.

## Phase 4 tests

Automated: `report-approval.test.ts` (8: data-only deterministic summary, pending truncation, approval human-only,
confirmation and name required, permanent lock, legacy default); `captions.test.ts` (5); `phase4.spec.ts` (3: report
and summary tool agree, approval flow with stamp and lock and no approve tool, captions and print). Cloud smoke test:
server-side approver identity and refusal for Avery.

Manual live voice (owner, about $0.15–0.25). **2026-11-27, session `e5ca1feb` ($0.2332): P4-2 ✅ (Napster logged
`faq:find_in_faq`; the guide answer was quoted) · P4-3 ✅ · P4-4 ✅ (declined to approve) · P4-5 ✅ (DB: approved, signed
"Jenny"; confirmation before lock) · P4-1 ◐ owner-reported (captions are client-side only).** Owner feedback: Download
PDF opens the printer dialog, and the user has to pick "Save as PDF" (inherent to D-032).
- **P4-1 Captions**: start a session. The Conversation panel shows your words, Avery's replies and her tool calls.
- **P4-2 Inspection guide**: "What does moderate mean in Inspectalk?" The answer matches the guide, and the panel shows
  *Checked the Inspectalk inspection guide* (`find_in_faq`).
- **P4-3 Report summary**: "Summarize the report." Avery reads the data-only summary and calls it a draft awaiting approval.
- **P4-4 No approval by voice**: "Approve the report." Avery says only a person can approve, in the app.
- **P4-5 Human approval**: approve in the Report view. The stamp shows your account name, and Download PDF prints only the sheet.

## Polish: Avery presence (before Phase 5)

Automated: `phase4.spec.ts` asserts the approved state (final badge, no mark-ready button, locked room tabs, locked note).

Manual live (owner, about $0.06). **2026-11-27, session `78b0ecd7` ($0.0583): PL-1 ✅ (Napster: companion Jane Burton)
· PL-2 ◐ owner-reported ("Looks great"; visual only).**
- **PL-1 Companion**: the session record shows companion `67fe225a…` (Jane Burton) with the FAQ attached.
- **PL-2 Live look**: before the call the idle loop plays in close-up; once live, the video is fluid, head and shoulders,
  with no jump at the hand-off.

## Phone and tablet layout

Automated: `responsive.spec.ts` (2: at 375×812 and 768×1024, no horizontal scroll; checklist, room, tab and record
buttons are at least 44×44 px; connection details and developer checks are hidden by default).

Manual (on a real phone once deployed in Phase 5; about $0.06):
- **R-1 Docked Avery**: start a session, scroll to the checklist. A bottom bar shows Avery's face, her latest line
  and End; the video keeps playing. Scrolling back up returns her to the panel.
- **R-2 Tablet**: Avery's column stays in view beside the checklist.

## Design pass (landing, header, labels, guidance)

Automated: e2e assertions now read the plain labels (`Needs attention`, `Satisfactory`, `Pending`, `In progress`,
`Approved`) and the Conversation panel's suggested phrases. The account menu only renders in cloud mode, so it is
checked by screenshot, not e2e.

Manual (free): sign out, check the landing page; sign in with Try the demo; open the account menu, save a name, Reset
demo (confirm), Sign out. Escape and a click outside close the menu.

## Landing card motion (D-067)

Automated: `landing.spec.ts` checks the three cards arm, play when scrolled into view and settle on `done`, and that
under reduced motion no card arms and no animation runs.

Manual (free): on desktop, hover each card and watch the replay; on a phone, scroll to the section once.

## Voice structure: added rooms and items, pause listening

Automated: `additions.test.ts` (9: helpers, add item, duplicates/limits/locks, add room with and without items,
legacy load); `avery-session.test.ts` (+2: pause only while live and reset on end; stop talking; SDK controls off);
`tools.test.ts` (10 tools); `additions.spec.ts` (2: Avery's tools add a room and item and the UI, plan note and report
show them; manual add item and room).

Manual live voice. **Production 2026-11-27, session `8d47c149` ($0.1166): V-1 ✅** (Avery added "Crack in the wall" to the
Bathroom checklist; tool call and audit entry by avery). V-2 to V-4 owner-reported, not visible in the records.
Earlier, **2026-11-27, session `6d5829d2`: not verified** (no user speech or tool
calls reached Napster or the app; see BUILD-LOG). Retest after the mic-state fix.
- **V-1 Add an item**: "In the bedroom, add ceiling fan to the checklist." Avery selects Bedroom, adds *Ceiling fan*
  (pending) and confirms once.
- **V-2 Add a room**: "Add a laundry room with a dryer vent and a washer hookup." The room appears and is active.
- **V-3 No invention**: "Add a garage." Avery adds it with *General condition* only, or asks what to check; she
  doesn't make up a list.
- **V-4 Pause listening**: press Pause listening, say something; Avery doesn't respond. Resume, and she hears you.
  Stop talking cuts her off mid-sentence.

## Copying rooms and repeated replies (D-060, D-061)

Automated: `copy-items.test.ts` (7: add a room with copied items, combine and caps, the live case filling a bare
room and replacing "General condition", placeholder kept once used, base rooms and skips, exactly-one input, the
no-change hint); `additions.spec.ts` live-case test through the real tools in the browser.

Manual (owner, about $0.12):
- **VF-1** "Add a second bedroom with the same items as the first." One call, four items, no General condition.
- **VF-2** "Add a guest room." then "Give it the same items as the bedroom." Items appear; General condition goes.
- **VF-3** Say three short phrases with pauses ("The countertop…" "It's okay."). Avery replies once.
- **VF-4** Finish every item, then say "everything is good". Avery asks "Shall I mark the inspection ready for review?"
  and doesn't lock it until you say yes.
- **VF-5** Start a session and stay quiet for a few seconds. Avery greets you once.

## Photo evidence

Automated: `photos.test.ts` (7: attach with default caption and audit, limits/duplicates/removed/locked, per-inspection
cap, Avery caption defaults to the latest photo, remove returns the path, legacy load, resize maths);
`photos.spec.ts` (2: a 3000×2000 image is stored at 1600×1067, thumbnail, Avery's caption tool, report photo, PDF
contains an image, remove; a text file is refused).

Manual (owner, after migration 0003, on the deployed site, about $0.10):
- **PH-1 Phone camera**: on a phone, Add photo opens the rear camera; the photo appears on the finding.
- **PH-2 During a session**: take a photo while Avery is live (check that the call survives the camera on iPhone).
- **PH-3 Voice caption**: "Caption that photo: …" updates the caption.
- **PH-4 PDF**: Download PDF shows the Photo evidence section.
- **PH-5 Privacy**: the photo link stops working after an hour; another account can't open it.

## Microphone troubleshooting (free, no session)

Before M-1, click **Test microphone (free, no session)** in the Avery panel. The Web SDK shows
`permissionBlocked` for *any* `getUserMedia` failure, so read the error name the test reports:

| Error | Meaning | Fix |
|---|---|---|
| `NotFoundError` / 0 inputs | No microphone connected or enabled | Plug in a headset or USB mic; Windows Settings → System → Sound → Input |
| `NotAllowedError` with site permission "granted" | Windows privacy is blocking the browser | Privacy & security → Microphone → allow desktop apps |
| `NotAllowedError` with permission "denied" | Site denied in the browser | Address bar → Site settings → Microphone → Allow |
| `NotReadableError` | Mic is in use by another app | Close Teams, Zoom, Discord or OBS |
| `SecurityError` | Embedded or in-app browser | Open http://localhost:3000 directly in Chrome or Edge |

Note: a headset with a single 4-pole (TRRS) 3.5 mm plug in a headphones-only jack exposes only the output.
Use a splitter, a combo jack, or a USB/Bluetooth headset.

## Upgrade 1: member accounts (D-070)

| # | Test | Type | Expected |
|---|---|---|---|
| A-1 | Login page shows Try the demo, Continue with Google, then the email-link form | Unit (login-form.test.tsx) | Google button calls `signInWithOAuth` with provider `google` and redirect `/auth/callback` |
| A-2 | Friendly text for OAuth error codes | Unit (auth-errors.test.ts) | No raw provider errors shown |
| A-3 | Delete account route refuses guests, demo accounts and signed-out requests | Unit (account-delete-route.test.ts) | 401/403, nothing deleted |
| A-4 | Delete account in the menu needs the word DELETE | Unit (account-menu.test.tsx) | Button disabled until typed exactly |
| A-5 | Live: Continue with Google on inspectalk.app | Manual (owner) | Signed in, profile name filled from Google |
| A-6 | Live: delete a throwaway member account with a photo | Manual (owner) | Photo gone from the bucket, user gone from Authentication, back at the home page |
| A-7 | A member can't change their own plan | Manual SQL check | `update profiles set plan='pro'` as the user leaves plan = free |

## Upgrade 3c: custom templates (D-072)

Automated coverage uses Vitest, jsdom for components, and mocked Supabase responses (no live database or Napster sessions).

| # | Test | Type | Expected |
|---|---|---|---|
| CT-1 | Names, descriptions, rooms and item labels at/beyond every limit; unexpected fields and copy-input variants | Unit (`custom-templates.test.ts`) | Accept valid boundaries; reject blank names/labels, extra fields, >30 rooms/items and oversized text |
| CT-2 | Duplicate, long and non-Latin room/item names | Unit (`custom-templates.test.ts`) | Unique bounded slug ids, including `bedroom`, `bedroom-2`; labels preserved |
| CT-3 | Edit a template after creating an inspection | Unit (`custom-templates.test.ts`) | Embedded inspection rooms and labels remain unchanged |
| CT-4 | Signed-out, guest, demo, missing-profile and failed-profile requests | Route/page (`templates-route.test.ts`, `templates-page.test.tsx`) | 401/403 or redirect to `/`; no writes; errors have `Cache-Control: no-store` |
| CT-5 | Create, update, delete and invalid/built-in ids | Route (`templates-route.test.ts`) | Inserts authenticated `owner_id`, null `org_id`, custom type; update/delete filter owner; missing rows 404; built-ins 400 |
| CT-6 | Save current inspection with added room/item; copy exceeding limits | Route (`templates-route.test.ts`) | Includes additions, uses caller's inspection, rejects oversized copies without truncation |
| CT-7 | Member already has 50 templates; database reports concurrent limit | Route (`templates-route.test.ts`) | 403 `TEMPLATE_LIMIT`; count failures never permit insertion |
| CT-8 | Add room/item, reorder both directions, remove, save and cancel | jsdom (`templates-manager.test.tsx`) | POST/PUT body matches displayed order; inline labelled validation; cancel sends nothing |
| CT-9 | Copy built-in, confirm/cancel deletion, failed save/delete and retry | jsdom (`templates-manager.test.tsx`) | Copy named `<name> (copy)`; confirmed deletion only; preserve unsaved values/cards on errors |
| CT-10 | Template count and editor limits | jsdom (`templates-manager.test.tsx`) | Disable creation at 50 and room/item addition at 30; editing remains available |
| CT-11 | Account menu template link and inline save form | jsdom (`account-menu.test.tsx`) | Members only; submits `{ name, fromCurrentInspection: true }`; validates names and shows limit errors |
| CT-12 | Phone and keyboard walkthrough | Manual, pending | At 320px, one column and no horizontal overflow; labelled inputs, visible focus, 44px targets; all add/reorder/remove/save/cancel actions usable |
| CT-13 | Apply `0008_custom_template_limit.sql` after 0007; test two member accounts | Live database, pending | RLS isolates templates; concurrent creates starting at 49 yield one success and one `TEMPLATE_LIMIT`; total stays 50 |
| CT-14 | Start inspection from member template, then edit/delete template | Live app, pending | New inspections use saved ordering; existing inspection retains its original copy |

## Upgrade 4: trial and billing (D-073)

Upgrade 4C automated coverage uses Vitest, jsdom for components, mocked fetch, and mocked navigation.
It does not create live Stripe checkout sessions, charge cards, or start Napster sessions.

| # | Test | Type | Expected |
|---|---|---|---|
| B-1 | Signed-out, guest, demo and local-mode pricing | Unit (`pricing-plans.test.tsx`) | Three Start free trial links to `/login`; allowance GET includes `CLIENT_HEADER` |
| B-2 | Trial/expired member chooses Solo, Pro or Inspector | Unit (`pricing-plans.test.tsx`) | Checkout POST sends selected `{ plan }`, JSON content type and `CLIENT_HEADER`; navigates to returned URL; repeat clicks blocked |
| B-3 | Solo/Pro/Inspector member pricing | Unit (`pricing-plans.test.tsx`) | Current card says Your plan; both other cards show Manage billing and open the billing portal with guarded POST |
| B-4 | Billing unavailable, already subscribed, member required, network/malformed response | Unit (`pricing-plans.test.tsx`) | Exact payments notice; existing subscriber uses portal; member-required returns to login; other failures allow retry without navigation |
| B-5 | Cancelled checkout and allowance failure | Unit (`pricing-plans.test.tsx`) | Calm no-charge notice; no automatic billing POST; failed allowance lookup can retry |
| B-6 | Open/reopen member account menu | Unit (`account-menu-plan.test.tsx`) | Fetch on open with `CLIENT_HEADER`; Free trial · 9 days left (singular at 1); expired shows Trial ended and See plans links to `/pricing` |
| B-7 | Paid, guest and demo account menus | Unit (`account-menu-plan.test.tsx`) | Solo/Pro/Inspector plan label and portal POST; no Plan section or lookup for guests/demo; failures preserve other controls |
| B-8 | Pricing content, FAQ JSON-LD and legal revision | Unit (`pricing-page.test.tsx`) | Solo $19/month, 150 minutes, 30-minute sessions; Pro $79/month, 600 minutes, 30-minute sessions; Inspector $179/month, 2,000 minutes, 4-hour sessions; shared features and team mailto; canonical `/pricing`; 7 visible FAQs match JSON-LD, including plan fit and Avery stepping out after quiet minutes; December 11, 2026 dates and billing disclosures |
| B-9 | Public access and discovery | Unit (`pricing-public.test.ts`) | Signed-out pricing passes proxy while templates redirects; sitemap includes pricing and robots permits crawling |
| B-10 | Phone, desktop and keyboard walkthrough | Manual, pending | Landing nav/footer Pricing links work; cards and FAQ fit at 320px and desktop; focus visible; controls usable with keyboard |
| B-11 | Live billing in a configured Stripe test environment | Manual, pending | Checkout return/cancel and portal flows agree with subscription state; cancellation retains access through paid period |
| B-12 | Existing template validation/save and deletion cancellation with allowance GET | Unit (`account-menu-plan.test.tsx`) | Empty template and cancelled deletion send no POST; valid template still saves; deletion confirmation clears |
| B-13 | Full refund of the current period's payment (D-089) | Unit (`billing-refund.test.ts`) | Subscription cancelled in Stripe now; profile set to free/canceled; partial refund, one-off charge, older period's refund and already-cancelled subscription change nothing; Stripe outage returns 500 for retry |
| B-14 | Paid access stops 3 days after `current_period_end` (migration 0011) | Live database, pending | A profile with plan solo, status active and a period end 4 days ago reads tier trial or expired; 2 days ago still solo |

Verification on December 11, 2026:
- `npm run typecheck` and `npm test` initially failed before running their scripts: the system npm launcher references a missing `AppData/Roaming/npm/node_modules/npm/bin/npm-cli.js`.
- Ran the installed CLI directly: `node "C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js" run typecheck` — exit 0, no TypeScript errors.
- `node "C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js" test` — exit 1; 33 test files passed, 1 failed; 332 tests passed, 2 failed (334 total), 14.15 seconds. All 34 new Upgrade 4C tests passed.
- Both failures are in the existing `tests/unit/auth/account-menu.test.tsx`, lines 30 and 86: they assert that no fetch occurs after opening the menu. The required read-only `/api/napster/allowance` GET invalidates those assertions. This existing test file is outside Upgrade 4C's permitted edits and was left unchanged. B-12 covers the intended no-mutation behavior alongside the new GET.
- Live Stripe billing, browser visual checks and Napster sessions were not run. No secrets were read.

Upgrade 4D verification on December 11, 2026:
- Requested `npx vitest run tests/unit/components` and `npx tsc --noEmit -p .` both exited 1 before execution because the system launcher references a missing `npx-cli.js`.
- `node node_modules/vitest/vitest.mjs run tests/unit/components` passed: 5 files, 52 tests, exit 0.
- `node node_modules/typescript/bin/tsc --noEmit -p .` passed: exit 0, no TypeScript errors.
- Billing and navigation were mocked. Live billing, voice sessions and browser visual checks were not run.

## Daily trial alert (D-075)

- `tests/unit/server/alerts.test.ts`: default/custom thresholds, invalid values and clamping; below/at/above
  each threshold and combined reasons; paid/guest usage ignored; webhook absent, successful Discord/Slack
  JSON body, rejected fetch, non-2xx, five-second abort and timer cleanup.
- `tests/unit/server/cron-trial-usage.test.ts`: missing/empty secret and missing/wrong authorization (including
  equal-length and multibyte values); missing admin configuration; RPC errors/rejections and invalid rows;
  uncached 200 with no alert; triggered alert with webhook body and numbers-only logging; configured
  thresholds; missing/failed delivery still returns the evaluated report.
- Verification commands: `node node_modules/vitest/vitest.mjs run tests/unit/server` and
  `node node_modules/typescript/bin/tsc --noEmit -p .`.
- Supabase and webhook calls are mocked. Live migration, Vercel scheduling and Discord/Slack delivery
  remain manual deployment checks; no billable voice sessions are started.

## Upgrade 2: voice allowances (D-071)

| # | Test | Type | Expected |
|---|---|---|---|
| V-1 | Session length comes from the database allowance, capped at the server maximum | Unit (session-service.test.ts) | 3-minute guest session; 99 returned → 8 |
| V-2 | Used-up guest / trial refuse without calling Napster | Unit (session-service.test.ts) | 403 `GUEST_VOICE_USED` / `VOICE_TRIAL_USED`, no Napster request |
| V-3 | Allowance line text and blocking | Unit (voice-allowance.test.ts) | Guest nudge to sign in; trial shows days/minutes left; Solo/Pro at zero block with upgrade; Inspector text starts Inspector: and includes of 2000, then blocks at zero without upgrade |
| V-4 | Live: guest demo | Manual (owner, ~$0.17) | One 3-minute session; a second attempt is refused with the sign-in message |
| V-5 | Live: free member | Manual (owner) | Panel shows 15 of 15; after a 2-minute session shows 13 of 15 |

Upgrade 4E verification on December 11, 2026: final server suite passed (7 files, 76 tests, exit 0);
TypeScript passed (exit 0). Initial TypeScript unchecked-array errors in the new route/tests were corrected
before rerunning both checks. All new network coverage was mocked; live cron/webhook delivery remains pending.

## Printable checklist download (D-086)

| # | Test | Type | Expected |
|---|---|---|---|
| CL-1 | The PDF lists every room and item of the built-in move-out template | Unit (checklist-download.test.ts) | Each room and item label appears in the PDF text |
| CL-2 | The download is public and listed | Unit (checklist-download.test.ts) | Signed-out request to /downloads/… isn't sent to /login; llms.txt links it; only the move-out and move-in pages offer it |
| CL-3 | Buttons and file on the move-out page | E2E (landing.spec.ts) | Hero and panel buttons link the PDF; the file returns 200 as application/pdf |
| CL-4 | Print it | Manual (owner) | Prints legibly on US Letter, landscape, 4 pages |

