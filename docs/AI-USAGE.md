# How I used AI

**Building it.** My main build partner was Claude Code (Anthropic's Claude Opus 5.5), with Napster's Omniagent plugin so
it could read the Napster docs directly. I decided what to build, the scope, the look and every deploy, and I tested
every live voice session myself. Claude wrote most of the code, tests and docs from my direction, ran the builds and
tests, and helped me debug by checking each live session against Napster's transcripts and the database. My API key
stayed on my machine and was never shared with it.

**Writing and video.** Claude drafted the README and my hackathon write-up in my voice, and I edited them. I recorded
the demo and the voiceover myself; Claude cut the video to under 3 minutes and placed my voiceover lines. Nothing in
the video was generated.

**Landing page.** I made a first draft with OpenAI Codex, and Claude rebuilt it inside the app in its own style.

**In the product.** Avery is a Napster Omniagent. She can only act through approved app tools, every finding is
recorded as reported by me, and only I can approve a report.
