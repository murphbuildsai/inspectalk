# Inspectalk: demo video shot list and narration

**Length:** about 2:45. The hackathon limit is **3 minutes**, so this leaves a 15-second margin. If a take runs long,
speed up the hand-ticking shot rather than cutting Avery.

**What the judges score:** an end-to-end walkthrough, narration that explains decisions, a large legible screen, and
the Napster API doing something a generic LLM couldn't. The voiceover lines below hit each one.

**The idea to get across:** you can do a whole inspection by talking, and everything Avery does is a real change in
the app that you can see.

**Two kinds of lines:**
- **To Avery**: say these live, while recording.
- **Voiceover**: record these afterwards and lay them over the video, only where Avery isn't talking. Or use them as
  on-screen captions if you'd rather not record a voiceover.

## Before you record

- **Record on a tablet in landscape.** It shows the app the way it's meant to be used, and it stays big and legible
  for judges. Use the tablet's built-in screen recorder with the microphone on. Do a 10-second test first to check
  that both your voice and Avery's come through. A phone works too, but the picture is small.
- Quiet room, earbuds if the speaker echoes, Do Not Disturb on so no notifications pop up.
- Each tap of **Try the demo** opens a brand-new private workspace with a fresh Westbrook inspection, so no reset is
  needed. Right after it opens, open the account menu, type your name in **Your name** and **Save**, so Avery greets
  you by name. Cut those few seconds in editing.
- For the photo step, **Add photo** opens the tablet's camera: point it at any sink or faucet, nothing that shows a
  real address or a person.
- Do one practice run. Each take costs about $0.12 to $0.25 of Napster credit, so three takes is under $1.
- If Avery mishears something, keep going and fix it by voice ("Actually, make that minor"). Corrections look good on
  camera.

## Shot list

On a tablet, scroll so the part you're talking about is on screen; judges watch at small sizes.

| Time | On screen | To Avery (live) | Voiceover |
|---|---|---|---|
| 0:00 | The landing page at inspectalk.vercel.app, then tap **Try the demo** (it opens your inspection directly). Save your name in the account menu (cut later) | | "Move-out inspections are a clipboard, a camera roll and an hour of typing. Inspectalk lets you just talk." |
| 0:08 | Click **Start session**. Avery comes up and greets you by name | (let her greet you) | "Avery is a live Napster Omniagent. She knows who I am, so she greets me by name." |
| 0:20 | Kitchen lights up on the plan | "Let's start with the kitchen. The faucet's leaking at the base." | |
| 0:27 | Avery asks how bad it is | "Minor." | |
| 0:32 | The finding slides in, Sink & faucet turns to Attention, the kitchen gets a red cloud | | "This is what a generic chatbot can't do. It would tell me what to click. Avery clicks it, through Edge MCP tools, in the real app." |
| 0:45 | Two items flip to Satisfactory | "The cabinets and countertops are fine." | |
| 0:53 | Click **Add photo** on the faucet finding and add your photo | | "Photos go to private storage, shrunk and stripped of location first." |
| 1:03 | The caption changes under the photo | "Caption that photo: water pooling at the faucet base." | |
| 1:12 | A new room appears with four items | "Add a second bedroom with the same items as the first." | |
| 1:24 | Avery answers from the guide | "What does moderate mean?" | "Answers come from our own inspection guide, a Napster FAQ, not from guesswork." |
| 1:38 | The finding changes to Moderate and shows as edited | "Actually, make the faucet moderate." | |
| 1:46 | Speed this up in editing: tick the remaining items by hand | | "I made one decision early: Avery and these buttons run the exact same engine. She can't take a shortcut or fake a result." |
| 1:58 | Avery lists anything still open, then asks before locking | "I'm finished." | |
| 2:05 | The status changes to Ready for review | "Yes." | "She asks before anything she can't undo." |
| 2:12 | Click **End session**, then the **Report** tab. Tick the review box, click **Approve report**. The stamp lands | | "Approval is always a person. Avery has no tool that can do it." |
| 2:24 | Click **Download PDF** and scroll to its Photo evidence section | | "A finished report, photos and all." |
| 2:32 | Scroll the **Activity** panel: every tool call with ok | | "Every step was a real tool call, checked and saved. The key stays on the server, sessions are capped, and the whole build used about two dollars of credit. That's Inspectalk." |
| 2:45 | End | | |

## If something goes wrong on camera

- **Avery answers twice or hears someone else:** tap **Pause listening**, wait a second, then resume. Cut it in editing.
- **She records the wrong thing:** "Remove that finding, I said it by mistake." She'll confirm first. This shows off a
  guardrail, so it's fine to keep.
- **The session drops:** click **Start session** again. The inspection is saved, so you pick up where you left off.
