# Inspectalk: guide for judges

**What it is:** a move-in/move-out property inspection you complete by talking. Avery, a Napster Omniagent with a live
video avatar, does the real work in the app: selecting rooms, recording findings, updating the checklist, correcting
and removing findings, and preparing the report. A person approves the report.

## Try it in 5 minutes
1. On your **phone or tablet**, open **https://sitescribe-olive.vercel.app** and tap **Try the demo** (no email needed).
   It's built to be held while you walk a unit. A laptop works too.
2. You get your own private inspection; other judges can't see or reset it. Open the account menu (top right), type
   your name in **Your name** and tap **Save**, so Avery greets you by name.
3. Click **Start session** and allow the microphone. Earbuds help in a noisy room.
4. Say, for example:
   - "Let's start with the kitchen. The faucet is leaking." (Avery asks for a severity.) "Moderate."
   - "The cabinets and countertops are fine."
   - "Add a laundry room with a dryer vent." / "In the bedroom, add ceiling fan to the checklist." (she adds only what you ask)
   - "What does moderate mean?" (answered from the Inspectalk Inspection Guide)
   - "Actually make the faucet minor." / "Remove that finding, I recorded it by mistake." (she confirms first)
   - "I'm finished, mark it ready for review." (she lists anything still pending, then asks before locking)
   - "Summarize the report."
   - On a finding, tap **Add photo** (your phone camera opens), then: "Caption that photo: water stain under the sink."
5. Open **Report**, tick the review box, click **Approve report**, then **Download PDF**.

## What to watch
- **Pause listening** mutes your microphone without ending the call; **Stop talking** interrupts Avery.
- **Conversation panel:** before you start, suggested phrases; then your words, Avery's replies, and every tool she calls with ok or rejected.
- **Plan:** redline clouds mark rooms with open findings; green checks mark completed rooms.
- **Activity:** each change is labeled *Avery tool*, *Manual* or *Synced*. They're the same engine.

## Napster features used
Persistent Omniagent with a v2 stock companion (idle loop before the call, close-up live video) and the *marin* voice · Web SDK 2 (WebRTC, inline layout, live captions
from `message_received`) · Edge MCP (11 tools: 9 that change the inspection, 2 read-only, and a live `state://inspection` resource) ·
per-user memory via `externalClientId` and `externalClientProfile` · FAQ collection (Inspectalk Inspection Guide) ·
`initialSpeech` personalisation · session and transcript APIs for verification.

## Guardrails (by design)
Avery never invents findings, never claims to have seen anything, never certifies safety or assigns liability, confirms
before removing a finding or locking the inspection, and **cannot approve reports**. All data is fictional (Westbrook
Residence).
