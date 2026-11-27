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
  ◐ owner-reported, not transcript-verified. Run 5: owner reports "noted" again (session `bfe0ee52`, transcript pending).
- **M-11 Room mentioned with a finding**: say "Let's start with the bathroom. The closet door is broken, moderate." Avery
  must select the bathroom first, or ask which room is meant (the bathroom has no closet item). ❌ FAIL in run 4 (recorded
  in the bedroom). Fixed by D-021 (engine invariant + instructions). Run 5: owner reports that Avery switched to the
  bathroom ◐ (owner-reported; transcript pending). The prompt itself was flawed (no closet item in the bathroom). The engine part is
  covered automatically: a `roomId` that differs from the active room is rejected with `ROOM_NOT_ACTIVE`.

After testing: `npm run napster:sessions` to list the sessions with their actual billed cost.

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
