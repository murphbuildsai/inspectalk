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
  | {
      kind: "cloud";
      supabase: SupabaseClient;
      userId: string;
      displayName: string | null;
      /** The current inspection's property, for Avery's greeting (D-072). */
      property?: { name: string; isFictional: boolean } | null;
    }
  | { kind: "local" };

/** Spend limits (D-055). Cloud mode enforces them in Postgres, so they hold across serverless instances. */
export function spendLimits() {
  return {
    dailyPerUser: intFromEnv("SITESCRIBE_DAILY_SESSIONS_PER_USER", 20, 1, 200),
    // Site-wide safety caps (protect the Napster balance if something goes wrong), sized for paying customers.
    globalDaily: intFromEnv("SITESCRIBE_GLOBAL_DAILY_SESSIONS", 1000, 1, 20000),
    maxActive: intFromEnv("SITESCRIBE_MAX_ACTIVE_SESSIONS", 25, 1, 200),
    maxMinutes: intFromEnv("SITESCRIBE_MAX_SESSION_MINUTES", 8, 1, 30),
    // Per-tier voice allowances (D-071, D-073), enforced in Postgres by reserve_session_slot_v4.
    guestMinutes: intFromEnv("SITESCRIBE_GUEST_SESSION_MINUTES", 3, 1, 30),
    /** 14-day Pro trial: voice minutes in total. */
    trialMinutes: intFromEnv("SITESCRIBE_TRIAL_MINUTES", 60, 0, 600),
    /** Paid plans: voice minutes per billing period. */
    soloMinutes: intFromEnv("SITESCRIBE_SOLO_MINUTES", 150, 0, 5000),
    proMinutes: intFromEnv("SITESCRIBE_PRO_MINUTES", 600, 0, 10000),
    /** Longest single session during the free trial. */
    memberSessionMinutes: intFromEnv("SITESCRIBE_MEMBER_SESSION_MINUTES", 30, 1, 60),
    // Inspector plan (D-073): sized for full home inspections (2-4 hours on site, ~13 a month).
    inspectorMinutes: intFromEnv("SITESCRIBE_INSPECTOR_MINUTES", 2000, 0, 20000),
    /** Paid plans: a session runs until the minutes run out, up to this ceiling (a backstop, not a usage limit). */
    paidSessionMinutes: intFromEnv("SITESCRIBE_PAID_SESSION_MINUTES", 240, 1, 300),
    // Paying members are limited by minutes; this only stops runaway reconnects.
    memberDailySessions: intFromEnv("SITESCRIBE_MEMBER_DAILY_SESSIONS", 60, 1, 500),
  };
}

const SLOT_ERRORS: Record<number, SessionServiceError> = {
  [-1]: { status: 429, code: "DAILY_LIMIT", message: "Session allowance reached for now." },
  [-2]: { status: 429, code: "RATE_LIMITED", message: "Please wait a few seconds.", retryAfterSeconds: 5 },
  [-3]: { status: 429, code: "GLOBAL_DAILY_LIMIT", message: "Today's demo sessions are used up." },
  [-4]: { status: 429, code: "TOO_MANY_ACTIVE", message: "Too many sessions are running right now.", retryAfterSeconds: 30 },
  [-5]: { status: 403, code: "GUEST_VOICE_USED", message: "The demo's voice session is used." },
  [-6]: { status: 403, code: "VOICE_MINUTES_USED", message: "Your voice minutes for this period are used." },
  [-7]: { status: 402, code: "PLAN_REQUIRED", message: "Your trial has ended. Choose a plan to keep using Avery." },
  [-8]: { status: 409, code: "ALREADY_LIVE", message: "Avery is still connected on another device or tab.", retryAfterSeconds: 60 },
};

/**
 * Time limit without a long-lived server (D-055): claim sessions older than maxMinutes that never
 * ended, and close them at Napster. Runs whenever a signed-in user starts or ends a session.
 */
export async function sweepOverdueSessions(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase.rpc("claim_overdue_sessions", { p_max_minutes: spendLimits().maxMinutes });
  if (error || !Array.isArray(data)) return 0;
  let ended = 0;
  for (const row of data as { connection_id: string | null }[]) {
    if (!row.connection_id) continue;
    try {
      await deleteConnection(row.connection_id);
      ended += 1;
      await recordUsageEvent({ event: "session_auto_ended", connectionId: row.connection_id });
    } catch (e) {
      if (e instanceof NapsterApiError && e.code === "ConnectionNotFound") continue; // already closed
      await recordUsageEvent({ event: "session_end_failed", connectionId: row.connection_id, detail: "sweep" });
    }
  }
  return ended;
}

async function resolveIdentity(principal: SessionPrincipal): Promise<
  | { ok: true; externalClientId: string; profile: Record<string, unknown>; usageId: number | null; allowedMinutes: number | null }
  | { ok: false; error: SessionServiceError }
> {
  if (principal.kind === "local") {
    return {
      ok: true,
      externalClientId: resolvePhase1ExternalClientId(),
      profile: { role: "property inspector (test identity)", app: "Inspectalk" },
      usageId: null,
      allowedMinutes: null,
    };
  }
  const secret = process.env.SITESCRIBE_IDENTITY_SECRET ?? "";
  if (secret.length < 32) {
    return { ok: false, error: { status: 503, code: "IDENTITY_NOT_CONFIGURED", message: "SITESCRIBE_IDENTITY_SECRET is missing or too short." } };
  }
  const limits = spendLimits();
  await sweepOverdueSessions(principal.supabase);
  const { data, error } = await principal.supabase.rpc("reserve_session_slot_v4", {
    p_daily_limit: limits.dailyPerUser,
    p_min_interval_seconds: 5,
    p_global_daily_limit: limits.globalDaily,
    p_max_active: limits.maxActive,
    p_member_daily_limit: limits.memberDailySessions,
    p_guest_minutes: Math.min(limits.guestMinutes, limits.maxMinutes),
    p_trial_minutes: limits.trialMinutes,
    p_solo_minutes: limits.soloMinutes,
    p_pro_minutes: limits.proMinutes,
    p_member_session_minutes: limits.memberSessionMinutes,
    p_inspector_minutes: limits.inspectorMinutes,
    p_paid_session_minutes: limits.paidSessionMinutes,
  });
  if (error) return { ok: false, error: { status: 503, code: "USAGE_CHECK_FAILED", message: "Couldn't check your session allowance." } };
  const row = (Array.isArray(data) ? data[0] : data) as { usage_id?: unknown; allowed_minutes?: unknown } | null;
  const slot = Number(row?.usage_id);
  const allowed = Number(row?.allowed_minutes);
  if (!Number.isFinite(slot) || slot <= 0) {
    return { ok: false, error: SLOT_ERRORS[slot] ?? SLOT_ERRORS[-1]! };
  }
  return {
    ok: true,
    externalClientId: deriveExternalClientId(principal.userId, secret),
    profile: {
      role: "property inspector",
      app: "Inspectalk",
      ...(principal.displayName ? { name: principal.displayName } : {}),
    },
    usageId: slot,
    // Never longer than the longest allowance any tier has; the database already applied the caller's own.
    allowedMinutes: Number.isFinite(allowed) && allowed > 0 ? Math.min(allowed, Math.max(limits.maxMinutes, limits.memberSessionMinutes, limits.paidSessionMinutes)) : limits.maxMinutes,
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

  // Local dev only: the in-memory guard (one long-lived process). Cloud mode uses the Postgres caps.
  const guard = getSessionGuard();
  if (principal.kind === "local") {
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
  }

  const identity = await resolveIdentity(principal);
  if (!identity.ok) return identity;
  // Cloud sessions run for the plan's allowance (D-071); local dev keeps the server-wide limit.
  const maxMinutes = identity.allowedMinutes ?? spendLimits().maxMinutes;

  try {
    const connection = await createAgentConnection(agentId, {
      channelType: "webrtc",
      externalClientId: identity.externalClientId,
      externalClientProfile: identity.profile,
      initialSpeech: buildInitialSpeech(
        principal.kind === "cloud" ? principal.displayName : null,
        principal.kind === "cloud" ? principal.property : null,
      ),
      tags: { app: "sitescribe", env: deploymentEnv(), phase: "5", mode: principal.kind },
    });
    await recordUsageEvent({ event: "session_created", connectionId: connection.connection.id });

    if (principal.kind === "cloud" && identity.usageId !== null) {
      await principal.supabase.rpc("attach_session_connection", {
        p_usage_id: identity.usageId,
        p_connection_id: connection.connection.id,
      });
      // The usage row is the session's durable handle: any server instance can end it (D-055).
      return { ok: true, token: connection.token, sessionRef: String(identity.usageId), maxMinutes };
    }

    const sessionRef = randomUUID();
    // Local dev: end from this process after maxMinutes even if the tab is abandoned.
    const timer = setTimeout(() => {
      const connectionId = guard.release(sessionRef);
      if (!connectionId) return;
      deleteConnection(connectionId)
        .then(() => recordUsageEvent({ event: "session_auto_ended", connectionId }))
        .catch(() => recordUsageEvent({ event: "session_end_failed", connectionId, detail: "auto" }));
    }, maxMinutes * 60_000);
    timer.unref?.();
    guard.track(sessionRef, connection.connection.id, timer);
    return { ok: true, token: connection.token, sessionRef, maxMinutes };
  } catch (error) {
    if (principal.kind === "cloud" && identity.usageId !== null) {
      // The connection was never created: free the slot so it doesn't count as running.
      await principal.supabase.rpc("end_session_usage", { p_usage_id: identity.usageId, p_reason: "create_failed" });
    }
    return { ok: false, error: sanitize(error) };
  }
}

/** "production" / "preview" on Vercel, "dev" elsewhere. Used as a Napster session tag. */
function deploymentEnv(): string {
  const env = process.env.VERCEL_ENV;
  return env === "production" || env === "preview" ? env : "dev";
}

/**
 * Heartbeat (D-073): the app reports in every minute while Avery is live. If the reports stop (phone died,
 * tab killed), the sweep closes the session at Napster within ~2 minutes and charges only the time used.
 * Returns live=false when the session is already over, so the app can end it.
 */
export async function heartbeatSession(
  sessionRef: string,
  principal: SessionPrincipal = { kind: "local" },
): Promise<{ ok: true; live: boolean } | { ok: false; error: SessionServiceError }> {
  if (principal.kind !== "cloud") return { ok: true, live: true };
  const usageId = Number(sessionRef);
  if (!Number.isSafeInteger(usageId) || usageId <= 0) return { ok: true, live: false };
  const { data, error } = await principal.supabase.rpc("session_heartbeat", { p_usage_id: usageId });
  if (error) return { ok: false, error: { status: 503, code: "USAGE_CHECK_FAILED", message: "Couldn't record the heartbeat." } };
  // Every member's heartbeat also closes other people's dead sessions, so nobody waits on a cron job.
  await sweepOverdueSessions(principal.supabase);
  return { ok: true, live: data === true };
}

export async function endSession(
  sessionRef: string,
  principal: SessionPrincipal = { kind: "local" },
): Promise<{ ok: true; ended: boolean } | { ok: false; error: SessionServiceError }> {
  let connectionId: string | null;
  if (principal.kind === "cloud") {
    const usageId = Number(sessionRef);
    if (!Number.isSafeInteger(usageId) || usageId <= 0) return { ok: true, ended: false };
    const { data, error } = await principal.supabase.rpc("end_session_usage", { p_usage_id: usageId, p_reason: "ended" });
    if (error) return { ok: false, error: { status: 503, code: "USAGE_CHECK_FAILED", message: "Couldn't record the session end." } };
    connectionId = typeof data === "string" && data ? data : null;
    await sweepOverdueSessions(principal.supabase);
  } else {
    connectionId = getSessionGuard().release(sessionRef);
  }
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
