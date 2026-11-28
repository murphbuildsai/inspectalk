import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** "Try the demo" (D-064): a private guest workspace per visitor, falling back to the shared demo account. */

const auth = { signInAnonymously: vi.fn(), signInWithPassword: vi.fn() };
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ auth }) }));
vi.mock("@/server/request-guard", () => ({ checkRequest: () => ({ ok: true }) }));

const { POST } = await import("@/app/api/auth/demo/route");
const call = () => POST(new Request("http://localhost:3000/api/auth/demo", { method: "POST" }));

describe("POST /api/auth/demo", () => {
  beforeEach(() => {
    vi.stubEnv("SITESCRIBE_DEMO_ENABLED", "true");
    vi.stubEnv("SITESCRIBE_DEMO_EMAIL", "demo@sitescribe.test");
    vi.stubEnv("SITESCRIBE_DEMO_PASSWORD", " correct-horse-battery ");
    vi.spyOn(console, "error").mockImplementation(() => {});
    auth.signInAnonymously.mockReset();
    auth.signInWithPassword.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("gives each visitor a private guest workspace and never touches the shared account", async () => {
    auth.signInAnonymously.mockResolvedValue({ error: null });
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, workspace: "guest" });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("falls back to the shared demo account when anonymous sign-ins are off (trimmed password)", async () => {
    auth.signInAnonymously.mockResolvedValue({ error: { code: "anonymous_provider_disabled", status: 422 } });
    auth.signInWithPassword.mockResolvedValue({ error: null });
    const res = await call();
    expect(await res.json()).toEqual({ ok: true, workspace: "shared" });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "demo@sitescribe.test", password: "correct-horse-battery" });
  });

  it("reports only Supabase's reason code when both fail", async () => {
    auth.signInAnonymously.mockResolvedValue({ error: { code: "anonymous_provider_disabled", status: 422 } });
    auth.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials", status: 400 } });
    const res = await call();
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body).toEqual({ error: "DEMO_SIGN_IN_FAILED", reason: "invalid_credentials" });
    expect(JSON.stringify(body)).not.toContain("correct-horse");
  });

  it("is off unless SITESCRIBE_DEMO_ENABLED=true", async () => {
    vi.stubEnv("SITESCRIBE_DEMO_ENABLED", "false");
    const res = await call();
    expect(res.status).toBe(403);
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });
});
