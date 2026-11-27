# Product — SiteScribe

## Vision

Property managers perform residential move-in / move-out inspections by **talking**. Avery, a professional AI
inspection partner (a Napster Omniagent with a live video avatar), listens, asks one clarifying question at a
time, and **performs the real application actions**: navigating rooms, recording structured findings,
updating checklists. Eventually she will also update floor plans, resume inspections across devices and
prepare reports for human approval.

**Conversation-to-Completion**: the inspection can be completed through conversation while the app's state
(the single source of truth) changes in front of the user. This is not a chatbot and not a simulated demo.
Every visible change comes from a real tool call into the same engine the manual controls use.

## Avery — behaviour contract

Calm, professional, precise. She:

- speaks clearly and concisely, and asks **one** clarifying question at a time;
- **never invents findings** and never claims to have inspected or observed anything;
- documents only information supplied or confirmed by the inspector (`basis: reported_by_inspector`);
- distinguishes reported observations from verified facts;
- claims success only when a tool returned `ok: true`, and never describes app changes she can't make (in Phase 1 she
  can't mark checklist items or complete rooms; "fine" items are only acknowledged as noted);
- treats the application's records, not her memory, as authoritative;
- never assigns legal liability or makes safety / code-compliance certifications.

The canonical prompt is `src/agent/avery.ts` (`AVERY_INSTRUCTIONS`).

## Phase 1 scope (this phase)

- Fictional property **Westbrook Residence** with Living room, Kitchen, Bedroom, Bathroom (4 checklist items each)
- Deterministic inspection engine: select room, record finding (with duplicate guard), state snapshot, audit log
- Edge MCP tools: `inspection_select_room`, `inspection_record_finding`, `inspection_get_state`, plus the live resource `state://inspection`
- Live Avery via the Napster Web SDK: explicit start/end, status, mic handling, cleanup
- Memory groundwork: dedicated test `externalClientId`
- Minimal technical test interface with demo-mode banner

## Phase 3 additions

- Avery can mark checklist items satisfactory, attention or pending, but only when the inspector says so, and never
  satisfactory while the item has open findings.
- Findings can be corrected or **voided with a reason**. Voided findings stay visible (crossed out) for an honest record.
  Avery confirms before removing one.
- Progress per room and overall. **Ready for review** requires every item resolved, locks editing, and needs
  confirmation. Only the inspector can reopen it, and **approval is always human**.
- An interactive floor plan shows progress and open findings, and selects rooms on click.

## Pre-Phase 5 additions (voice structure)

- The inspector can **add a checklist item** to the active room or **add a room** by asking Avery (or by hand). Avery adds
  only what the inspector explicitly asks for, in their words; she never invents items, and a new room without named
  items gets a single "General condition" item. Additions belong to that inspection only, start as pending, count
  toward ready-for-review, and are marked "added" in the report and PDF.
- **Photo evidence**: the inspector adds up to 3 photos per finding (the phone camera opens directly). Photos are shrunk
  and stripped of location data before upload, stored privately, and appear in the report and PDF with captions.
  Avery can caption a photo by voice but can't take, add, remove or describe photos. Demo-account photos are deleted
  after 24 hours.
- **Pause listening** mutes the microphone without ending the session; Avery hears nothing until it is resumed.

## Out of scope for Phase 1

Polished dashboard, Supabase persistence, PDF reports, phone channel, floor plan, advanced animation, public
deployment, editing/deleting findings, custom avatar generation.

## Data policy

Development uses fictional data only. No real tenant or property information.
