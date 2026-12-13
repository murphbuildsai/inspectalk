import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy, config } from "@/proxy";
import { analyticsPathPrefixes, isAnalyticsPath } from "@/lib/analytics-paths";
import { SITE_URL } from "@/lib/site";

vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }));
afterEach(() => vi.unstubAllEnvs());

const CLIENT_CONFIG = JSON.stringify({
  analytics: { scriptSrc: "/a1b2c3/script.js", eventEndpoint: "/a1b2c3/event", viewEndpoint: "/a1b2c3/view" },
});

/** Vercel Web Analytics (D-087). */
describe("Vercel Web Analytics", () => {
  it("renders the Analytics component from the Next.js entry point in the root layout", () => {
    const layout = readFileSync(join(process.cwd(), "src", "app", "layout.tsx"), "utf8");
    expect(layout).toContain('import { Analytics } from "@vercel/analytics/next";');
    expect(layout).toContain("<Analytics />");
  });

  it("knows the fixed /_vercel/ path and the build-time intake path", () => {
    expect(analyticsPathPrefixes(undefined, undefined)).toEqual(["/_vercel/"]);
    expect(analyticsPathPrefixes(CLIENT_CONFIG, undefined)).toEqual(["/_vercel/", "/a1b2c3/"]);
    expect(analyticsPathPrefixes(undefined, "/custom-base")).toEqual(["/_vercel/", "/custom-base/"]);
    // Bad or hostile config never widens the list to the whole site or another host.
    expect(analyticsPathPrefixes("not json", undefined)).toEqual(["/_vercel/"]);
    expect(analyticsPathPrefixes(JSON.stringify({ analytics: { scriptSrc: "/script.js", viewEndpoint: "//evil.example/view", eventEndpoint: "https://x.example/e" } }), undefined)).toEqual(["/_vercel/"]);
  });

  it("matches analytics paths only", () => {
    const prefixes = analyticsPathPrefixes(CLIENT_CONFIG, undefined);
    expect(isAnalyticsPath("/_vercel/insights/view", prefixes)).toBe(true);
    expect(isAnalyticsPath("/a1b2c3/view", prefixes)).toBe(true);
    expect(isAnalyticsPath("/templates", prefixes)).toBe(false);
    expect(isAnalyticsPath("/a1b2c3", prefixes)).toBe(false);
  });

  it("lets analytics requests from signed-out visitors through the auth proxy", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fictional.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-public-key");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG", CLIENT_CONFIG);
    for (const path of ["/_vercel/insights/script.js", "/_vercel/insights/view", "/a1b2c3/script.js", "/a1b2c3/view"]) {
      const res = await proxy(new NextRequest(`${SITE_URL}${path}`, { method: path.endsWith(".js") ? "GET" : "POST" }));
      expect(res.headers.get("location"), path).toBeNull();
    }
    // A private page still goes to /login.
    const res = await proxy(new NextRequest(`${SITE_URL}/templates`));
    expect(res.headers.get("location")).toBe(`${SITE_URL}/login`);
  });

  it("keeps /_vercel/ out of the proxy matcher", () => {
    expect(config.matcher[0]).toContain("_vercel/");
  });

  it("describes the analytics on the privacy page", () => {
    const privacy = readFileSync(join(process.cwd(), "src", "app", "privacy", "page.tsx"), "utf8");
    expect(privacy).toContain("Vercel Web Analytics");
    expect(privacy).toContain("does not set cookies");
  });
});
