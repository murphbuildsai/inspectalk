# AI usage disclosure

Inspectalk is built with material AI assistance. This file records what AI did and what humans decided.

## Development assistance

- **Tool**: Claude Code (Anthropic, model Claude Opus 5.5) in the Claude desktop app, with the Napster
  Omniagent plugin (agent skills plus the docs MCP server).
- **Phase 1 (2026-11-26)**: Claude researched the Napster docs and package sources, proposed the architecture,
  and wrote the application code, tests, scripts and documentation in this repository. It ran the builds and tests and made
  the free/admin Napster API calls (key check, catalog browse, agent creation) from scripts on the owner's machine.
- **Phases 2 to 5 and polish (2026-11-26 to 2026-11-28)**: the same way. Claude wrote the persistence, report and PDF,
  deployment, photo evidence, voice fixes, look upgrade and documentation, ran the automated tests, and checked every
  live session against Napster's transcript and the database. It also drafted the README, this submission write-up and
  the demo narration in the owner's voice, for the owner to edit.
- **Human (project owner)** decisions: stack, product vision and scope, project folder, companion (first Xuemei Ko,
  then Jane Burton for her v2 avatar) and voice (marin), which features to build, the visual direction, every deploy,
  and all acceptance testing of live voice behaviour. The owner entered the API key locally;
  it was never shared with the AI.
- **Landing page (2026-11-28)**: a first draft was made separately with OpenAI Codex (a standalone marketing site).
  Claude rebuilt it inside the app in the product's own style, keeping its headline and its Speak / Structure / Export
  story, with fresh screenshots of the real app. Codex's room photos and demo video were not used.

## AI in the product

- Avery is a **Napster Omniagent** (realtime voice/video). Her behaviour is set by `src/agent/avery.ts`.
- Avery only acts through allowlisted, validated application tools. Findings are always marked as reported
  by the human inspector. Reports require human approval; Avery has no tool that can approve.
