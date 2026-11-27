# AI usage disclosure

SiteScribe is built with material AI assistance. This file records what AI did and what humans decided.

## Development assistance

- **Tool**: Claude Code (Anthropic, model Claude Opus 5.5) in the Claude desktop app, with the Napster
  Omniagent plugin (agent skills plus the docs MCP server).
- **Phase 1 (2026-11-26)**: Claude researched the Napster docs and package sources, proposed the architecture,
  and wrote the application code, tests, scripts and documentation in this repository. It ran the builds and tests and made
  the free/admin Napster API calls (key check, catalog browse, agent creation) from scripts on the owner's machine.
- **Human (project owner)** decisions: stack, product vision and scope, project folder, companion (Xuemei Ko)
  and voice (marin), and all acceptance testing of live voice behaviour. The owner entered the API key locally;
  it was never shared with the AI.

## AI in the product

- Avery is a **Napster Omniagent** (realtime voice/video). Her behaviour is set by `src/agent/avery.ts`.
- Avery only acts through allowlisted, validated application tools. Findings are always marked as reported
  by the human inspector. Reports will require human approval (Phase 4).
