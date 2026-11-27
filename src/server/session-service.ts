import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildInitialSpeech } from "@/agent/avery";
import { resolveAgentId } from "./napster/agent-config";
import { NapsterApiError, createAgentConnection, deleteConnection, getApiKey } from "./napster/client";
import { deriveExternalClientId, resolvePhase1ExternalClientId } from "./identity";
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

/**
 * Who the session is for. Cloud mode: the authenticated user (per-user HMAC memory identity,
 * profile name, durable daily limit in Postgres). Local mode: the Phase 1 test identity.
 */
export type SessionPrincipal =
  | { kind: "cloud"; supabase: SupabaseClient; userId: string; displayName: string | null }
  | { kind: "local" };

async function resolveIdentity(principal: SessionPrincipal): Promise<
  | { ok: true; externalClientId: string; profile: Record<string, unknown>; usageId: number | null }
  | { ok: false; error: SessionServiceError }
> {
  if (principal.kind === "local") {
    return {
      ok: true,
      externalClientId: resolvePhase1ExternalClientId(),
      profile: { role: "property inspector (test identity)", app: "SiteScribe" },
      usageId: null,
    };
  }
  const secret = process.env.SITESCRIBE_IDENTITY_SECRET ?? "";
  if (secret.length < 32) {
    return { ok: false, error: { status: 503, code: "IDENTITY_NOT_CONFIGURED", message: "SITESCRIBE_IDENTITY_SECRET is missing or too short." } };
  }
  const dailyLimit = intFromEnv("SITESCRIBE_DAILY_SESSIONS_PER_USER", 20, 1, 200);
  const { data, error } = await principal.supabase.rpc("reserve_session_slot", {
    p_daily_limit: dailyLimit,
    p_min_interval_seconds: 5,
  });
  if (error) return { ok: false, error: { status: 503, code: "USAGE_CHECK_FAILED", message: "Couldn't check your session allowance." } };
  if (data === null || data === undefined) {
    return { ok: false, error: { status: 429, code: "DAILY_LIMIT", message: "Session allowance reached for now." } };
  }
  return {
    ok: true,
    externalClientId: deriveExternalClientId(principal.userId, secret),
    profile: {
      role: "property inspector",
      app: "SiteScribe",
      ...(principal.displayName ? { name: principal.displayName } : {}),
    },
    usageId: Number(data),
  };
}

export async function startSession(principal: SessionPrincipal = { kind: "local" }): Promise<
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

  const identity = await resolveIdentity(principal);
  if (!identity.ok) return identity;

  try {
    const connection = await createAgentConnection(agentId, {
      channelType: "webrtc",
      externalClientId: identity.externalClientId,
      externalClientProfile: identity.profile,
      initialSpeech: buildInitialSpeech(principal.kind === "cloud" ? principal.displayName : null),
      tags: { app: "sitescribe", env: "dev", phase: "3", mode: principal.kind },
    });
    if (principal.kind === "cloud" && identity.usageId !== null) {
      await principal.supabase.rpc("attach_session_connection", {
        p_usage_id: identity.usageId,
        p_connection_id: connection.connection.id,
      });
    }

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
