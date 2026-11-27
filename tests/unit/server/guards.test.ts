import { describe, expect, it } from "vitest";
import { SessionGuard } from "@/server/session-guard";
import { checkRequest } from "@/server/request-guard";
import { deriveExternalClientId, isValidExternalClientId, resolvePhase1ExternalClientId } from "@/server/identity";

describe("SessionGuard (spend guard)", () => {
  const make = () => new SessionGuard({ maxSessionsPerProcess: 2, minIntervalMs: 5000, maxConcurrent: 1 });

  it("enforces a minimum interval between session creations", () => {
    const g = make();
    expect(g.reserve(0).ok).toBe(true);
    g.release("x");
    expect(g.reserve(1000)).toMatchObject({ ok: false, code: "RATE_LIMITED", retryAfterSeconds: 4 });
  });

  it("enforces a per-process session cap", () => {
    const g = make();
    expect(g.reserve(0).ok).toBe(true);
    expect(g.reserve(10_000).ok).toBe(true);
    expect(g.reserve(20_000)).toMatchObject({ ok: false, code: "SESSION_CAP_REACHED" });
  });

  it("limits concurrently tracked sessions and releases them", () => {
    const g = make();
    g.reserve(0);
    g.track("ref1", "conn1");
    expect(g.reserve(10_000)).toMatchObject({ ok: false, code: "TOO_MANY_ACTIVE" });
    expect(g.release("ref1")).toBe("conn1");
    expect(g.release("ref1")).toBeNull();
    expect(g.reserve(10_000).ok).toBe(true);
  });
});

describe("checkRequest", () => {
  const H = (h: Record<string, string>) => new Headers(h);
  const good = { host: "localhost:3000", "x-sitescribe-client": "sitescribe-web", origin: "http://localhost:3000", "sec-fetch-site": "same-origin" };

  it("accepts same-origin local requests with the client header", () => {
    expect(checkRequest(H(good), "http://localhost:3000/api/napster/session")).toEqual({ ok: true });
  });
  it("rejects hosts that aren't this deployment (D-056)", () => {
    const vercel = { ...good, host: "sitescribe.vercel.app", origin: "https://sitescribe.vercel.app" };
    expect(checkRequest(H(vercel), "https://sitescribe.vercel.app/api", {})).toMatchObject({ ok: false, code: "HOST_NOT_ALLOWED" });
    expect(checkRequest(H(vercel), "https://sitescribe.vercel.app/api", { VERCEL_PROJECT_PRODUCTION_URL: "sitescribe.vercel.app" })).toEqual({ ok: true });
    expect(checkRequest(H(vercel), "https://sitescribe.vercel.app/api", { VERCEL_URL: "other-abc.vercel.app" })).toMatchObject({ ok: false });
    const custom = { ...good, host: "demo.sitescribe.app", origin: "https://demo.sitescribe.app" };
    expect(checkRequest(H(custom), "https://demo.sitescribe.app/api", { SITESCRIBE_ALLOWED_HOSTS: "x.test, Demo.SiteScribe.app" })).toEqual({ ok: true });
  });
  it("rejects missing client header", () => {
    const { ["x-sitescribe-client"]: _drop, ...rest } = good;
    void _drop;
    expect(checkRequest(H(rest), "http://localhost:3000/api")).toMatchObject({ ok: false, code: "MISSING_CLIENT_HEADER" });
  });
  it("rejects cross-origin callers", () => {
    expect(checkRequest(H({ ...good, origin: "https://evil.example" }), "http://localhost:3000/api")).toMatchObject({ ok: false, code: "FORBIDDEN_ORIGIN" });
    expect(checkRequest(H({ ...good, "sec-fetch-site": "cross-site" }), "http://localhost:3000/api")).toMatchObject({ ok: false, code: "FORBIDDEN_ORIGIN" });
  });
});

describe("externalClientId", () => {
  it("Phase 1 test identity matches Napster's documented pattern", () => {
    expect(isValidExternalClientId(resolvePhase1ExternalClientId())).toBe(true);
  });
  it("derived per-user ids are stable, distinct, and pattern-compliant", () => {
    const secret = "s".repeat(32);
    const a1 = deriveExternalClientId("2f1a1e5c-7b4e-4c55-9d43-1f2b3c4d5e6f", secret);
    const a2 = deriveExternalClientId("2f1a1e5c-7b4e-4c55-9d43-1f2b3c4d5e6f", secret);
    const b = deriveExternalClientId("another-user", secret);
    expect(a1).toBe(a2);
    expect(a1).not.toBe(b);
    expect(isValidExternalClientId(a1)).toBe(true);
    expect(a1).toHaveLength(32);
  });
  it("rejects UUIDs/emails as raw ids", () => {
    expect(isValidExternalClientId("2f1a1e5c-7b4e-4c55-9d43-1f2b3c4d5e6f")).toBe(false); // 36 chars
    expect(isValidExternalClientId("inspector@example.com")).toBe(false);
  });
});
