# Architectural decisions

| ID | Date | Decision | Rationale | Decided by |
|---|---|---|---|---|
| D-001 | 2026-11-26 | Next.js 16 App Router + React 19 + TS strict + Tailwind 4 + Zod 4; Vitest + Playwright | Owner-specified stack; no documented incompatibility found | Owner |
| D-002 | 2026-11-26 | TypeScript **6.0.3**, not 7.0.2 (npm latest) | TS 7 is the new native compiler; Next 16's build-time type-check integration was not verified against it. Revisit after the hackathon | Claude (owner may override) |
| D-003 | 2026-11-26 | Hand-written scaffold instead of `create-next-app` | The folder name `SiteScribe` is not a valid npm package name; we wanted exact pinned versions and no ESLint/template churn | Claude |
| D-004 | 2026-11-26 | Persistent Omniagent (`POST /public/agents`) plus per-session `POST /public/agents/{id}/connections` | Required by brief; one agent config, memory per companion + client id | Owner |
| D-005 | 2026-11-26 | Tool names use underscores (`inspection_select_room`) | The SDK passes names unchanged to the realtime model; underscore names are valid for every function-calling provider, while dot names may not be | Claude |
| D-006 | 2026-11-26 | Severity scale `cosmetic / minor / moderate / major` | Small, unambiguous, maps "minor damage" directly; no "safety" level, to avoid implied certification | Claude (owner to confirm) |
| D-007 | 2026-11-26 | Duplicate guard: identical room + item + normalized description + severity within 60 s returns the existing finding | Prevents duplicate mutations from repeated tool execution or double clicks without needing client-supplied idempotency keys (the model can't provide stable ones) | Claude |
| D-008 | 2026-11-26 | Pure engine with injected clock/actor; framework-free store; UI and tools call the same store methods | Determinism, testability, single code path (acceptance test 10) | Claude |
| D-009 | 2026-11-26 | Resource `state://inspection` registered | Passes the resource gate: the inspector changes rooms and findings by hand | Claude |
| D-010 | 2026-11-26 | Session endpoint: localhost-only + client header + same-origin + spend guard + server auto-end | No unrestricted credit-consuming endpoint before auth exists | Claude |
| D-011 | 2026-11-26 | Web SDK `inline` layout in our own container, started only by a button (no SDK launcher) | Explicit start control in our UI, status mirrored from `onSessionStatusChange` | Claude |
| D-012 | 2026-11-26 | Companion **Xuemei Ko** (`69a43e91-…`), voice **marin** | Selected from 3 stock options | **Owner** |
| D-013 | 2026-11-26 | Phase 1 memory identity `sitescribe-test-inspector-01`; Phase 2 HMAC-derived per-user id | Conforms to `^[A-Za-z0-9_-]{1,32}$`; no shared global identity among real users | Claude (per brief) |
| D-014 | 2026-11-26 | Project location `G:\SiteScribe` | Owner chose drive G:\ via folder picker; subfolder created | Owner |
| D-015 | 2026-11-26 | `state://inspection` pushes only manual (out-of-band) changes; Avery's own mutations are reported by the tool result alone | Live run 1 showed duplicate spoken confirmations, plausibly from mid-turn echo pushes. This also matches the Edge MCP resource-gate guidance | Owner approved |
| D-016 | 2026-11-26 | Avery instructions: tool first, confirm once; greet by remembered name | Same issue; plus an attempt to improve memory recall | Owner approved |
| D-018 | 2026-11-26 | Edge MCP registration is replaced when the registrar functions change (HMR), still a no-op on StrictMode remount | The once-per-document guard kept a stale resource subscription after a hot update, so D-015 never took effect in live run 2 | Claude (bug fix) |
| D-019 | 2026-11-26 | Checklist status tool (`inspection_set_checklist_status` + manual control) deferred to Phase 3 | Keep Phase 1 to the three approved tools | **Owner** |
| D-020 | 2026-11-26 | Instructions explicitly list what Avery cannot change and forbid "marked/completed" language without a tool result | Run 3: Avery claimed checklist effects that never happened | **Owner** approved |
| D-021 | 2026-11-26 | Findings are recorded only in the active room (`ROOM_NOT_ACTIVE` otherwise); Avery selects a named room first and names the room when confirming | Run 4 recorded a "bathroom" finding in the bedroom. Ties every finding to what is visible on screen | **Owner** approved |
| D-022 | 2026-11-26 | Phase 2 database: **hosted Supabase** (free tier) | No Docker on the dev PC; the same project works for the Vercel deploy | **Owner** |
| D-023 | 2026-11-26 | Sign-in: **Supabase Auth email magic link + seeded demo account** (one-click demo sign-in for judges) | Low friction for judges; real users get their own identity | **Owner** |
| D-024 | 2026-11-26 | Storage: **inspection aggregate (JSONB) + version** (optimistic concurrency) + append-only `audit_events` | Keeps the pure engine unchanged; fastest path. Normalize later if reports need it | **Owner** |
| D-025 | 2026-11-26 | Cross-device: **live sync via Supabase Realtime** on the inspection row | A phone and laptop stay in sync during an inspection | **Owner** |
| D-026 | 2026-11-27 | Phase 3 scope: checklist status tool, edit + void findings, ready-for-review status, interactive floor plan | Completes the inspection flow by voice | **Owner** |
| D-027 | 2026-11-27 | Removing a finding = **void with reason** (kept, crossed out, excluded from the report); `inspection_void_finding` is `destructiveHint` (Avery confirms first) | Honest audit trail | **Owner** |
| D-028 | 2026-11-27 | An item with open findings stays `attention`; setting it `satisfactory`/`pending` is rejected (`ITEM_HAS_FINDINGS`). Voiding or moving the last finding returns the item to `pending` | The record can't contradict itself | **Owner** |
| D-029 | 2026-11-27 | Ready for review requires every item resolved, locks edits, and is `destructiveHint`; only the inspector can reopen; **approval is never a tool** | Human approval stays human | Claude (per brief) |
| D-030 | 2026-11-27 | Phase 3 fields use Zod defaults (`status: active`, `voided: null`, `updatedAt: null`) | Inspections saved before Phase 3 keep loading. Verified live on the demo row | Claude |
| D-031 | 2026-11-27 | The inspector's name goes into `initialSpeech`, sanitized server-side | Live run P2-6: the profile name alone didn't produce a named greeting | Claude |
| D-017 | 2026-11-26 | Playwright runs against `next build && next start` on :3100 | Next 16 allows only one `next dev` per project, so e2e can't run while the owner's dev server is up | Claude |
