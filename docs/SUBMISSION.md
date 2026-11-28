# SiteScribe: submission write-up (draft)

> Draft for the Napster API Ignite Hackathon form. Paste each section into the matching field.

## Name

SiteScribe

## Tagline

Do a property inspection by talking. Avery records it for you.

## Try it

https://sitescribe-olive.vercel.app → click **Try the demo** (no email needed). Chrome or Edge with a microphone works
best. The property is fictional.

Code: https://github.com/murphbuildsai/sitescribe

## Inspiration

Move-in and move-out inspections are slow. You walk the unit with a clipboard or a form on your phone, take a bunch of
photos, and then spend another chunk of time typing it all up into a report. Your hands are busy the whole time.
I remember home inspectors walking through with me, juggling a clipboard and struggling to do it all by hand. I like
working smarter, not harder, and that looked like a lot of hard work that didn't need to be.

I wanted to see if you could just talk your way through it, and have an AI partner do the paperwork while you look at
the walls. Not a chatbot that tells you what it *would* do, but one that actually does it in the app.

## What it does

You open an inspection and start a session with Avery, a live video agent. Then you talk the way you'd walk the unit:

- "Let's start with the kitchen. The faucet leaks at the base." Avery selects the kitchen, asks how bad it is, and
  records the finding against the sink and faucet.
- "The cabinets and countertops are fine." She ticks those items off.
- "Add a second bedroom with the same items as the first." She adds the room with its checklist.
- "Caption that photo: water pooling at the faucet base." You take the photo on your phone; she captions it.
- "What does moderate mean?" She answers from our inspection guide.
- "I'm finished." She checks what's still open, then asks before she locks it for review.

Everything she does shows up on screen as it happens: the floor plan, the checklist, the findings list, and an activity
log that shows each action and whether it worked. At the end there's a report with every room, finding, photo and the
full history, and it downloads as a PDF. A person approves the report. Avery can't.

## How I built it

The main idea is that Avery and the buttons use the exact same code. Every change, whether you tap it or say it, goes
through one inspection engine and gets saved to the database. Avery doesn't get a shortcut and she can't fake anything.

Napster pieces I used:

- **Omniagent**: Avery is a persistent agent with a stock companion, the *marin* voice, and her own instructions.
- **Web SDK 2**: live video and voice in the browser, mute and unmute, interrupting her, and live captions.
- **Edge MCP**: 11 tools that Avery can call, like record finding, set checklist status, add room and caption photo.
  Each one checks its inputs and returns ok or not ok, and Avery is told to only say something worked if it did. She
  also gets a live view of the inspection, so she knows when I change something by hand.
- **Memory**: each inspector gets their own identity, so Avery remembers you and greets you by name.
- **FAQ collection**: the inspection guide she answers questions from.
- **Voice settings**: turn detection and noise reduction, tuned after testing.
- **Sessions and transcripts API**: after every live test I pulled the transcript and checked it against the database,
  so I knew what really happened, not what I thought happened.

The rest is Next.js, React and TypeScript, Supabase for sign-in, the database and private photo storage, and Vercel
for hosting. There are 175 unit tests and 26 browser tests, and none of them spend Napster credits.

I kept it safe to put online: the API key only lives on the server, you have to sign in to start a session, and
there are daily caps on sessions and an 8 minute limit on each one. The whole build used about $2.33 of Napster credit.

## Challenges I ran into

- **Avery talking twice.** If I paused mid-sentence ("The countertop…" "It's okay."), she'd answer both halves and
  repeat herself. I fixed it by having her wait a bit longer for silence, and by telling her when an action didn't
  change anything so she doesn't announce it again.
- **She gave up on a task.** When I asked her to give a new room the same items as another room, she told me to do it
  by hand, because no tool could do that. So I added it to her tools, and now it's one step.
- **She locked the inspection without asking.** "Everything is good" isn't the same as "lock it." Now she asks a clear
  question first and waits for a yes.
- **Deploying.** A missing letter in one environment variable name, an extra space in a password, and a pasted key
  that got cut off. Each one broke sign-in or sessions in a different way, and I had to go through them one at a time.
- **Other people talking.** If someone nearby is talking, Avery can hear them as you. Noise reduction doesn't filter
  other voices, so there's a Pause listening button for that.

## What I'm proud of

That it actually works end to end. You can do a whole inspection by talking, and every claim Avery makes is backed by
a real change you can see. I'm also proud of how honest it is. She never says she saw something, she never certifies
anything as safe, she never invents a finding, and she can't approve her own work.

## What I learned

Testing with real sessions and then reading the transcript taught me more than anything else. A few times I thought a
feature worked, and the transcript showed it didn't. Small things like how long she waits after you stop talking make
a big difference in how natural it feels.

## What's next

Templates for different kinds of properties, more than one property per account, and a smarter way to handle other
voices in the room.

## Built with

Napster Omniagent, Napster Web SDK, Napster Edge MCP, Next.js, React, TypeScript, Tailwind CSS, Supabase, Vercel,
Zod, Vitest, Playwright. Built with help from Claude Code (details in `docs/AI-USAGE.md`).
