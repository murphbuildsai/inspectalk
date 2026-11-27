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
    const rpc = vi.fn(async (fn: string) => ({ data: fn === "reserve_session_slot" ? 42 : null, error: null }));
    const { startSession } = await load();
    const result = await startSession({ kind: "cloud", supabase: { rpc } as never, userId: "user-abc", displayName: "Billy" });
    expect(result.ok).toBe(true);
    const body = JSON.parse(String((fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.externalClientId).toMatch(/^u_[A-Za-z0-9_-]{30}$/);
    expect(body.externalClientId).not.toBe("sitescribe-test-inspector-01");
    expect(body.externalClientProfile).toMatchObject({ name: "Billy" });
    expect(rpc).toHaveBeenCalledWith("reserve_session_slot", { p_daily_limit: 20, p_min_interval_seconds: 5 });
    expect(rpc).toHaveBeenCalledWith("attach_session_connection", { p_usage_id: 42, p_connection_id: "sess_9" });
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
