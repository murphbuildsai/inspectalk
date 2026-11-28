# Inspectalk: written summary

> For the Napster API Ignite Hackathon form (500 words max; everything below the line counts and is under the limit).
> Live build: https://sitescribe-olive.vercel.app → **Try the demo** (no email needed). Best on a phone or tablet; a laptop works too.
> Code: https://github.com/murphbuildsai/sitescribe

---

**Inspectalk: do a property inspection by talking. Avery records it for you.**

## What I built and the problem it solves

Move-in and move-out inspections are slow: a clipboard, a pile of photos, then more time typing it all into a
report. Inspectalk lets you just talk, on the phone or tablet in your hand. Avery, a live video agent, selects rooms, records
findings with a severity, ticks off the checklist, adds rooms and items, captions photos, and gets the report ready,
while you watch it all happen on screen. You approve the report and download it as a PDF.

## Who it's for and what they were doing before

Property managers, landlords and inspectors. Before, it was a clipboard or a form on a phone, with your hands full the
whole time. I remember home inspectors walking through with me, juggling a clipboard and struggling to do it all by
hand. I like working smarter, not harder, and that looked like hard work that didn't need to be.

## Napster capabilities I used and why they matter

- **Omniagent and Web SDK 2**: a persistent agent with a live face and voice in the browser, so it feels like walking
  the unit with a partner.
- **Edge MCP**: this is the core. Avery has 11 tools that change the real app, like record finding, set checklist
  status and add room, plus a live view of the inspection. A chatbot tells you what to click. Avery clicks it.
- **Memory**: each inspector gets their own identity, so she greets you by name and remembers you.
- **FAQ collection**: she answers "what does moderate mean?" from our inspection guide, not from guesswork.
- **Voice settings**: turn detection and noise reduction, tuned from real sessions.
- **Sessions and transcripts API**: I checked every live test against the database, so I knew what really happened.

## Key technical decisions and tradeoffs

- **One engine.** Avery and the buttons call the same code and save the same way. She can't take a shortcut or fake a
  result, and every tool returns ok or not ok.
- **Honest by design.** Findings are always recorded as reported by the inspector. She never claims she saw anything,
  never certifies safety, asks before removing a finding or locking the inspection, and can't approve.
- **Safe to put online.** The API key stays on the server, sessions need a sign-in, and there are daily caps and an
  8-minute limit. The whole build used about $2.33 of credit.
- **Tradeoffs.** Avery waits a bit longer after you stop talking, so she doesn't answer half a sentence. She can caption
  photos but can't see them. The floor plan is a sketch, not a measured drawing. And other people talking nearby can be
  heard as you, so there's a Pause listening button.

## What I'd build next

Inspection templates for different property types, more than one property per account, and letting Avery look at a
photo to suggest a finding for the inspector to confirm.
