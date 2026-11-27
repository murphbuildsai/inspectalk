import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

export const AgentConfigSchema = z.object({
  agentId: z.string().min(1),
  companionId: z.string().min(1),
  companionName: z.string().optional(),
  voiceId: z.string().optional(),
  name: z.string(),
  updatedAt: z.string(),
});

export type AgentConfig = z.infer<typeof AgentConfigSchema>;

export const AGENT_CONFIG_PATH = path.join(process.cwd(), ".napster", "agent.json");

/** Resolve the persistent Omniagent ID: NAPSTER_AGENT_ID override, else .napster/agent.json. */
export async function resolveAgentId(): Promise<string | null> {
  const override = process.env.NAPSTER_AGENT_ID?.trim();
  if (override) return override;
  try {
    const raw = await readFile(AGENT_CONFIG_PATH, "utf8");
    return AgentConfigSchema.parse(JSON.parse(raw)).agentId;
  } catch {
    return null;
  }
}
