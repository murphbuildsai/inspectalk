# Roadmap

Deadline: **2026-11-30 18:00 ET** internal (23:59 PT official). Budget: $150 Napster credits.

| Phase | Scope | Status |
|---|---|---|
| **1 — Technical foundation** | Scaffold, secure token endpoint, persistent Omniagent, live WebRTC session, inspection engine, 3 Edge MCP tools + 1 resource, memory groundwork, test UI, docs | Implemented; live voice tests pending owner verification |
| 2 — Persistence & identity | Supabase schema, auth (magic link + demo), server-authoritative writes, per-user `externalClientId`, cross-device live sync, durable per-user limits | ✅ Merged to `main` (magic link retest deferred) |
| 3 — Full inspection flow | ✅ Implemented and live-verified on `phase-3/inspection-flow`: checklist status tool, edit/void findings, ready-for-review, floor plan, progress, name greeting. Originally listed: modify/remove findings, checklist status tool `inspection_set_checklist_status` (satisfactory / attention / pending; deferred from Phase 1, D-019), inspection status transitions, clarifying-question patterns, interactive floor plan | Not started |
| 4 — Reports & polish | Report for human approval (print-to-PDF), Avery report summary tool, redesign, live captions, Napster FAQ guide, demo script + judge guide | Implemented on `phase-4/report-polish`; live voice check pending |
| After the hackathon | Google sign-in (Supabase Google provider; owner sets up the Google Cloud OAuth client), with the email link kept as a fallback | In progress (D-070) |
| 5 — Submission | Vercel deployment with auth + quotas, demo video, write-up, AI-usage disclosure | Not started |

Optional/stretch (owner approval needed): phone channel, knowledge base (inspection standards), custom avatar.
| Upgrades 1–3 | Google sign-in and member accounts (D-070), voice allowances (D-071), templates and real properties (D-072) | Done (Dec 2026) |
