import { mkdir, readFile, writeFile } from "node:fs/promises";
import {
  AVERY_AGENT_NAME,
  AVERY_AGENT_TAGS,
  AVERY_COMPANION,
  AVERY_DEFAULT_VOICE,
  AVERY_INSTRUCTIONS,
  AVERY_TEMPERATURE,
  AVERY_TURN_DETECTION,
  AVERY_NOISE_REDUCTION,
} from "../../src/agent/avery";
import { napster } from "./_api";

/**
 * Create OR reuse SiteScribe's single persistent Omniagent. Idempotent:
 *  1. If .napster/agent.json exists and the agent still exists → reuse (PATCH config with --update).
 *  2. Else if an agent named AVERY_AGENT_NAME exists in the project → adopt it.
 *  3. Else → POST /public/agents once.
 *
 * Usage: npm run napster:ensure-agent -- --companion <companionId> [--voice marin] [--update]
 */
type Agent = { id: string; companionId: string; name?: string | null; voiceId?: string };

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
// Default companion comes from src/agent/avery.ts so the agent and the UI media can't drift apart.
const companionId = flag("companion") ?? AVERY_COMPANION.id;
const voiceId = flag("voice") ?? AVERY_DEFAULT_VOICE;
const update = args.includes("--update");

const CONFIG_PATH = ".napster/agent.json";

const desired = {
  companionId,
  name: AVERY_AGENT_NAME,
  voiceId,
  providerSettings: {
    instructions: AVERY_INSTRUCTIONS,
    temperature: AVERY_TEMPERATURE,
    turnDetection: { ...AVERY_TURN_DETECTION },
    noiseReduction: { ...AVERY_NOISE_REDUCTION },
  },
  tags: { ...AVERY_AGENT_TAGS },
};

async function save(agent: Agent) {
  await mkdir(".napster", { recursive: true });
  await writeFile(
    CONFIG_PATH,
    JSON.stringify(
      {
        agentId: agent.id,
        companionId: agent.companionId,
        voiceId: agent.voiceId ?? voiceId,
        name: agent.name ?? AVERY_AGENT_NAME,
        updatedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
  console.log(`Saved ${CONFIG_PATH} (agent ID only, no secrets).`);
}

async function existingFromConfig(): Promise<Agent | null> {
  try {
    const cfg = JSON.parse(await readFile(CONFIG_PATH, "utf8")) as { agentId: string };
    const { data } = await napster<Agent>("GET", `/public/agents/${encodeURIComponent(cfg.agentId)}`);
    return data;
  } catch {
    return null;
  }
}

let agent = await existingFromConfig();
if (!agent) {
  const { data } = await napster<Agent[]>("GET", `/public/agents?search=${encodeURIComponent(AVERY_AGENT_NAME)}`);
  agent = data.find((a) => a.name === AVERY_AGENT_NAME) ?? null;
  if (agent) console.log(`Adopting existing agent ${agent.id} (found by name).`);
}

if (agent) {
  if (companionId && agent.companionId !== companionId) {
    console.warn(
      `Existing agent uses companion ${agent.companionId}; requested ${companionId}. Pass --update to switch it.`,
    );
  }
  if (update) {
    const patch = { ...desired, companionId: companionId ?? agent.companionId };
    const { data } = await napster<Agent>("PATCH", `/public/agents/${encodeURIComponent(agent.id)}`, patch);
    agent = data;
    console.log(`✓ Updated agent ${agent.id} configuration.`);
  } else {
    console.log(`✓ Reusing agent ${agent.id} (no changes; pass --update to push config).`);
  }
  await save(agent);
} else {
  if (!companionId) {
    console.error("No agent exists yet. Pass --companion <companionId> (from npm run napster:companions).");
    process.exit(2);
  }
  const { data } = await napster<Agent>("POST", "/public/agents", desired);
  console.log(`✓ Created agent ${data.id} (companion ${data.companionId}, voice ${data.voiceId}).`);
  await save(data);
}
