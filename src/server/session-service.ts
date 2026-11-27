import "server-only";
import { randomUUID } from "node:crypto";
import { AVERY_INITIAL_SPEECH } from "@/agent/avery";
import { resolveAgentId } from "./napster/agent-config";
import { NapsterApiError, createAgentConnection, deleteConnection, getApiKey } from "./napster/client";
import { resolvePhase1ExternalClientId } from "./identity";
import { SessionGuard } from "./session-guard";
import { recordUsageEvent } from "./usage-ledger";

/** Napster error codes that are safe and useful to surface to the browser. */
const SAFE_UPSTREAM_CODES = new Set([
  "ConcurrentSessionLimitReached",
  "InactiveSubscription",
  "RequestRateLimitExceeded",
  "ConnectionNotFound",
]);

export type SessionServiceError = {
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
};

function intFromEnv(name: string, fallback: number, min: number, max: number): number {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

type GlobalWithGuard = typeof globalThis & { __SITESCRIBE_SESSION_GUARD__?: SessionGuard };

/** One guard per server process (survives dev-mode module re-evaluation). */
export function getSessionGuard(): SessionGuard {
  const g = globalThis as GlobalWithGuard;
  g.__SITESCRIBE_SESSION_GUARD__ ??= new SessionGuard({
    maxSessionsPerProcess: intFromEnv("SITESCRIBE_MAX_SESSIONS_PER_PROCESS", 15, 1, 100),
    minIntervalMs: 5_000,
    maxConcurrent: 2,
  });
  return g.__SITESCRIBE_SESSION_GUARD__;
}

export function liveSessionsEnabled(): boolean {
  return process.env.SITESCRIBE_LIVE_SESSIONS_ENABLED === "true";
}

export async function startSession(): Promise<
  { ok: true; token: string; sessionRef: string; maxMinutes: number } | { ok: false; error: SessionServiceError }
> {
  if (!liveSessionsEnabled()) {
    return {
      ok: false,
      error: {
        status: 403,
        code: "LIVE_SESSIONS_DISABLED",
        message: "Live sessions are disabled. Set SITESCRIBE_LIVE_SESSIONS_ENABLED=true in .env.local.",
      },
    };
  }

  try {
    getApiKey();
  } catch {
    return { ok: false, error: { status: 503, code: "API_KEY_MISSING", message: "Server API key is not configured." } };
  }

  const agentId = await resolveAgentId();
  if (!agentId) {
    return {
      ok: false,
      error: { status: 503, code: "AGENT_NOT_CONFIGURED", message: "Run `npm run napster:ensure-agent` first." },
    };
  }

  const guard = getSessionGuard();
  const decision = guard.reserve(Date.now());
  if (!decision.ok) {
    return {
      ok: false,
      error: {
        status: 429,
        code: decision.code,
        message: "Session request blocked by the local spend guard.",
        retryAfterSeconds: decision.retryAfterSeconds,
      },
    };
  }

  try {
    const connection = await createAgentConnection(agentId, {
      channelType: "webrtc",
      externalClientId: resolvePhase1ExternalClientId(),
      externalClientProfile: { role: "property inspector (test identity)", app: "SiteScribe" },
      initialSpeech: AVERY_INITIAL_SPEECH,
      tags: { app: "sitescribe", env: "dev", phase: "1" },
    });

    const sessionRef = randomUUID();
    const maxMinutes = intFromEnv("SITESCRIBE_MAX_SESSION_MINUTES", 8, 1, 30);
    // Hard budget stop: end the session from the backend after maxMinutes even if the tab is abandoned.
    const timer = setTimeout(() => {
      const connectionId = guard.release(sessionRef);
      if (!connectionId) return;
      deleteConnection(connectionId)
        .then(() => recordUsageEvent({ event: "session_auto_ended", connectionId }))
        .catch(() => recordUsageEvent({ event: "session_end_failed", connectionId, detail: "auto" }));
    }, maxMinutes * 60_000);
    timer.unref?.();
    guard.track(sessionRef, connection.connection.id, timer);
    await recordUsageEvent({ event: "session_created", connectionId: connection.connection.id });

    return { ok: true, token: connection.token, sessionRef, maxMinutes };
  } catch (error) {
    return { ok: false, error: sanitize(error) };
  }
}

export async function endSession(sessionRef: string): Promise<{ ok: true; ended: boolean } | { ok: false; error: SessionServiceError }> {
  const connectionId = getSessionGuard().release(sessionRef);
  if (!connectionId) return { ok: true, ended: false };
  try {
    await deleteConnection(connectionId);
    await recordUsageEvent({ event: "session_end_requested", connectionId });
    return { ok: true, ended: true };
  } catch (error) {
    // ConnectionNotFound means the SDK teardown already closed it — that is success.
    if (error instanceof NapsterApiError && error.code === "ConnectionNotFound") return { ok: true, ended: true };
    await recordUsageEvent({ event: "session_end_failed", connectionId });
    return { ok: false, error: sanitize(error) };
  }
}

function sanitize(error: unknown): SessionServiceError {
  if (error instanceof NapsterApiError) {
    const code = SAFE_UPSTREAM_CODES.has(error.code) ? error.code : "UPSTREAM_ERROR";
    return {
      status: error.status === 429 ? 429 : 502,
      code,
      message: "The Napster API rejected the request.",
      retryAfterSeconds: error.retryAfterSeconds,
    };
  }
  return { status: 500, code: "INTERNAL_ERROR", message: "Unexpected server error." };
}
