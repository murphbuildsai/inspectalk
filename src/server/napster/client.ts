import "server-only";
import { z } from "zod";

/**
 * Minimal server-side Napster API client. Only the endpoints Inspectalk uses
 * at request time live here. The API key is read from process.env on the
 * server and is never returned, logged or sent to the browser.
 */

export const NAPSTER_API_BASE = "https://napster-api.napster.com";

export class NapsterApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(`Napster API error ${status} (${code})`);
    this.name = "NapsterApiError";
  }
}

export function getApiKey(): string {
  const key = process.env.NAPSTER_API_KEY?.trim();
  if (!key || key.startsWith("replace-with")) {
    throw new NapsterApiError(500, "MissingApiKey");
  }
  return key;
}

const ConnectionResponseSchema = z.object({
  token: z.string().min(1),
  connection: z.object({ id: z.string().min(1) }),
});

export type CreateConnectionRequest = {
  channelType: "webrtc";
  externalClientId?: string;
  externalClientProfile?: Record<string, unknown>;
  initialSpeech?: string;
  tags?: Record<string, string>;
};

async function napsterFetch(path: string, init: RequestInit): Promise<Response> {
  const response = await fetch(`${NAPSTER_API_BASE}${path}`, {
    ...init,
    headers: {
      "X-Api-Key": getApiKey(),
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!response.ok) {
    let code = "UnknownError";
    try {
      const body: unknown = await response.json();
      const parsed = z
        .union([z.object({ code: z.string() }), z.array(z.object({ code: z.string() })).min(1)])
        .safeParse(body);
      if (parsed.success) code = Array.isArray(parsed.data) ? parsed.data[0]!.code : parsed.data.code;
    } catch {
      // Non-JSON error body; keep the generic code.
    }
    const retryAfter = Number(response.headers.get("retry-after"));
    throw new NapsterApiError(response.status, code, Number.isFinite(retryAfter) ? retryAfter : undefined);
  }
  return response;
}

/** POST /public/agents/{agentId}/connections — create a WebRTC session for the persistent Omniagent. */
export async function createAgentConnection(agentId: string, body: CreateConnectionRequest) {
  const response = await napsterFetch(`/public/agents/${encodeURIComponent(agentId)}/connections`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return ConnectionResponseSchema.parse(await response.json());
}

/** DELETE /public/connections/{connectionId} — end a live session from the backend. */
export async function deleteConnection(connectionId: string): Promise<void> {
  await napsterFetch(`/public/connections/${encodeURIComponent(connectionId)}`, { method: "DELETE" });
}
