import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** MOCKED Napster API (global fetch stub). No live calls, no credits used. */
const FAKE_KEY = "test-key-should-never-leak-1234567890";

vi.mock("@/server/napster/agent-config", () => ({ resolveAgentId: async () => "agent_test123" }));
vi.mock("@/server/usage-ledger", () => ({ recordUsageEvent: async () => {} }));

async function load() {
  vi.resetModules();
  delete (globalThis as Record<string, unknown>).__SITESCRIBE_SESSION_GUARD__;
  return import("@/server/session-service");
}

beforeEach(() => {
  vi.stubEnv("NAPSTER_API_KEY", FAKE_KEY);
  vi.stubEnv("SITESCRIBE_LIVE_SESSIONS_ENABLED", "true");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("startSession", () => {
  it("refuses (without calling Napster) when live sessions are disabled", async () => {
    vi.stubEnv("SITESCRIBE_LIVE_SESSIONS_ENABLED", "false");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { startSession } = await load();
    await expect(startSession()).resolves.toMatchObject({ ok: false, error: { code: "LIVE_SESSIONS_DISABLED" } });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("calls the documented connection endpoint with X-Api-Key and memory identity", async () => {
    const fetchSpy = vi.fn(async () =>
      new Response(JSON.stringify({ token: "tok_abc", connection: { id: "sess_1" } }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const { startSession } = await load();
    const result = await startSession();
    expect(result).toMatchObject({ ok: true, token: "tok_abc" });
    const [url, init] = fetchSpy.mock.calls[0]! as unknown as [string, RequestInit];
    expect(url).toBe("https://napster-api.napster.com/public/agents/agent_test123/connections");
    expect((init.headers as Record<string, string>)["X-Api-Key"]).toBe(FAKE_KEY);
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ channelType: "webrtc", externalClientId: "sitescribe-test-inspector-01" });
    expect(JSON.stringify(result)).not.toContain(FAKE_KEY);
    expect(JSON.stringify(result)).not.toContain("sess_1"); // connection id stays server-side
  });

  it("sanitizes upstream errors and never echoes the key", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response(JSON.stringify({ code: "SomeInternalThing", description: `bad key ${FAKE_KEY}` }), { status: 500 }),
    ));
    const { startSession } = await load();
    const result = await startSession();
    expect(result).toMatchObject({ ok: false, error: { code: "UPSTREAM_ERROR", status: 502 } });
    expect(JSON.stringify(result)).not.toContain(FAKE_KEY);
  });

  it("passes through safe, actionable Napster codes", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response(JSON.stringify({ code: "ConcurrentSessionLimitReached" }), { status: 409 }),
    ));
    const { startSession } = await load();
    await expect(startSession()).resolves.toMatchObject({ ok: false, error: { code: "ConcurrentSessionLimitReached" } });
  });

  it("cloud mode: per-user HMAC identity, profile name, and the durable allowance RPC", async () => {
    vi.stubEnv("SITESCRIBE_IDENTITY_SECRET", "x".repeat(40));
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ token: "tok", connection: { id: "sess_9" } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    const rpc = vi.fn(async (fn: string) => ({ data: fn === "reserve_session_slot_v4" ? [{ usage_id: 42, allowed_minutes: 8 }] : fn === "claim_overdue_sessions" ? [] : null, error: null }));
    const { startSession } = await load();
    const result = await startSession({ kind: "cloud", supabase: { rpc } as never, userId: "user-abc", displayName: "Billy" });
    expect(result.ok).toBe(true);
    const body = JSON.parse(String((fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.externalClientId).toMatch(/^u_[A-Za-z0-9_-]{30}$/);
    expect(body.externalClientId).not.toBe("sitescribe-test-inspector-01");
    expect(body.externalClientProfile).toMatchObject({ name: "Billy" });
    expect(rpc).toHaveBeenCalledWith("reserve_session_slot_v4", {
      p_daily_limit: 20,
      p_min_interval_seconds: 5,
      p_global_daily_limit: 1000,
      p_max_active: 25,
      p_member_daily_limit: 60,
      p_guest_minutes: 3,
      p_trial_minutes: 60,
      p_solo_minutes: 150,
      p_pro_minutes: 600,
      p_member_session_minutes: 30,
      p_inspector_minutes: 2000,
      p_paid_session_minutes: 240,
    });
    expect(rpc).toHaveBeenCalledWith("attach_session_connection", { p_usage_id: 42, p_connection_id: "sess_9" });
    expect(result).toMatchObject({ sessionRef: "42", maxMinutes: 8 });
    expect(JSON.parse(String((fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1].body)).tags).toMatchObject({ phase: "5", env: "dev" });
  });

  it("cloud mode: the global daily cap and the active-session cap refuse without calling Napster (D-055)", async () => {
    vi.stubEnv("SITESCRIBE_IDENTITY_SECRET", "x".repeat(40));
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { startSession } = await load();
    for (const [code, expected] of [[-3, "GLOBAL_DAILY_LIMIT"], [-4, "TOO_MANY_ACTIVE"], [-2, "RATE_LIMITED"]] as const) {
      const rpc = vi.fn(async (fn: string) => ({ data: fn === "reserve_session_slot_v4" ? [{ usage_id: code, allowed_minutes: 0 }] : [], error: null }));
      await expect(startSession({ kind: "cloud", supabase: { rpc } as never, userId: "u", displayName: null })).resolves.toMatchObject({
        ok: false,
        error: { code: expected, status: 429 },
      });
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("cloud mode: plan allowances set the session length and refuse used-up guests and trials (D-071)", async () => {
    vi.stubEnv("SITESCRIBE_IDENTITY_SECRET", "x".repeat(40));
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ token: "tok", connection: { id: "sess_g" } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    const { startSession } = await load();
    const principal = (rpc: unknown) => ({ kind: "cloud" as const, supabase: { rpc } as never, userId: "u", displayName: null });
    const short = vi.fn(async (fn: string) => ({ data: fn === "reserve_session_slot_v4" ? [{ usage_id: 50, allowed_minutes: 3 }] : [], error: null }));
    await expect(startSession(principal(short))).resolves.toMatchObject({ ok: true, maxMinutes: 3 });
    // Paid sessions run until the minutes run out, up to the 240-minute backstop (D-073).
    const longPaid = vi.fn(async (fn: string) => ({ data: fn === "reserve_session_slot_v4" ? [{ usage_id: 51, allowed_minutes: 180 }] : [], error: null }));
    await expect(startSession(principal(longPaid))).resolves.toMatchObject({ ok: true, maxMinutes: 180 });
    const tooLong = vi.fn(async (fn: string) => ({ data: fn === "reserve_session_slot_v4" ? [{ usage_id: 52, allowed_minutes: 999 }] : [], error: null }));
    await expect(startSession(principal(tooLong))).resolves.toMatchObject({ ok: true, maxMinutes: 240 });
    fetchSpy.mockClear();
    for (const [code, expected] of [[-5, "GUEST_VOICE_USED"], [-6, "VOICE_MINUTES_USED"], [-7, "PLAN_REQUIRED"], [-8, "ALREADY_LIVE"]] as const) {
      const rpc = vi.fn(async (fn: string) => ({ data: fn === "reserve_session_slot_v4" ? [{ usage_id: code, allowed_minutes: 0 }] : [], error: null }));
      await expect(startSession(principal(rpc))).resolves.toMatchObject({ ok: false, error: { code: expected } });
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("cloud mode: overdue sessions are ended at Napster before a new one starts; end uses the usage row", async () => {
    vi.stubEnv("SITESCRIBE_IDENTITY_SECRET", "x".repeat(40));
    const calls: string[] = [];
    const fetchSpy = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${String(url).replace(/^https?:\/\/[^/]+/, "")}`);
      return new Response(JSON.stringify({ token: "tok", connection: { id: "sess_new" } }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchSpy);
    const rpc = vi.fn(async (fn: string) => ({
      data: fn === "claim_overdue_sessions" ? [{ usage_id: 7, connection_id: "sess_old" }] : fn === "reserve_session_slot_v4" ? [{ usage_id: 43, allowed_minutes: 8 }] : fn === "end_session_usage" ? "sess_new" : null,
      error: null,
    }));
    const { startSession, endSession } = await load();
    const principal = { kind: "cloud" as const, supabase: { rpc } as never, userId: "u", displayName: null };
    const started = await startSession(principal);
    expect(started).toMatchObject({ ok: true, sessionRef: "43" });
    expect(calls[0]).toBe("DELETE /public/connections/sess_old");
    await expect(endSession("43", principal)).resolves.toEqual({ ok: true, ended: true });
    expect(rpc).toHaveBeenCalledWith("end_session_usage", { p_usage_id: 43, p_reason: "ended" });
    expect(calls).toContain("DELETE /public/connections/sess_new");
    await expect(endSession("not-a-number", principal)).resolves.toEqual({ ok: true, ended: false });
  });

  it("cloud mode: refuses (without calling Napster) when the daily allowance is used up", async () => {
    vi.stubEnv("SITESCRIBE_IDENTITY_SECRET", "x".repeat(40));
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    const { startSession } = await load();
    await expect(startSession({ kind: "cloud", supabase: { rpc } as never, userId: "u", displayName: null })).resolves.toMatchObject({
      ok: false,
      error: { code: "DAILY_LIMIT", status: 429 },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("cloud mode: refuses when the identity secret is missing", async () => {
    vi.stubEnv("SITESCRIBE_IDENTITY_SECRET", "short");
    vi.stubGlobal("fetch", vi.fn());
    const { startSession } = await load();
    await expect(startSession({ kind: "cloud", supabase: { rpc: vi.fn() } as never, userId: "u", displayName: null })).resolves.toMatchObject({
      ok: false,
      error: { code: "IDENTITY_NOT_CONFIGURED" },
    });
  });

  it("rate-limits back-to-back session creation", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response(JSON.stringify({ token: "t", connection: { id: "c" } }), { status: 200 }),
    ));
    const { startSession } = await load();
    expect((await startSession()).ok).toBe(true);
    await expect(startSession()).resolves.toMatchObject({ ok: false, error: { code: expect.stringMatching(/RATE_LIMITED|TOO_MANY_ACTIVE/) } });
  });
});

describe("heartbeatSession (D-073)", () => {
  it("records the beat, sweeps dead sessions, and reports whether the session is still live", async () => {
    const { heartbeatSession } = await load();
    const rpc = vi.fn(async (fn: string) => ({ data: fn === "session_heartbeat" ? true : [], error: null }));
    const principal = { kind: "cloud" as const, supabase: { rpc } as never, userId: "u", displayName: null };
    await expect(heartbeatSession("42", principal)).resolves.toEqual({ ok: true, live: true });
    expect(rpc).toHaveBeenCalledWith("session_heartbeat", { p_usage_id: 42 });
    expect(rpc).toHaveBeenCalledWith("claim_overdue_sessions", expect.anything());
    const over = vi.fn(async (fn: string) => ({ data: fn === "session_heartbeat" ? false : [], error: null }));
    await expect(heartbeatSession("42", { ...principal, supabase: { rpc: over } as never })).resolves.toEqual({ ok: true, live: false });
  });

  it("rejects bad refs without touching the database, and is a no-op locally", async () => {
    const { heartbeatSession } = await load();
    const rpc = vi.fn();
    await expect(heartbeatSession("not-a-number", { kind: "cloud", supabase: { rpc } as never, userId: "u", displayName: null })).resolves.toEqual({ ok: true, live: false });
    expect(rpc).not.toHaveBeenCalled();
    await expect(heartbeatSession("8e0b9d0a-1d3c-4a52-9a37-1e1b2f7f0c11")).resolves.toEqual({ ok: true, live: true });
  });

  it("fails closed with a clear code when the database is unavailable", async () => {
    const { heartbeatSession } = await load();
    const rpc = vi.fn(async () => ({ data: null, error: { message: "down" } }));
    await expect(heartbeatSession("42", { kind: "cloud", supabase: { rpc } as never, userId: "u", displayName: null })).resolves.toMatchObject({ ok: false, error: { code: "USAGE_CHECK_FAILED" } });
  });
});
