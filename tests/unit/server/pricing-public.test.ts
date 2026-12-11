import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { SITE_URL } from "@/lib/site";

vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }));
afterEach(() => vi.unstubAllEnvs());

describe("Public pricing route", () => {
  it("allows signed-out pricing while keeping member pages protected", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fictional.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-public-key");
    const pricing = await proxy(new NextRequest(`${SITE_URL}/pricing?billing=cancelled`));
    expect(pricing.status).toBe(200);
    expect(pricing.headers.get("location")).toBeNull();
    const privatePage = await proxy(new NextRequest(`${SITE_URL}/templates`));
    expect(privatePage.headers.get("location")).toBe(`${SITE_URL}/login`);
  });

  it("lists pricing in the sitemap and allows crawlers", () => {
    expect(sitemap().some((entry) => entry.url === `${SITE_URL}/pricing`)).toBe(true);
    const rules = robots().rules;
    const all = Array.isArray(rules) ? rules : [rules];
    expect(all.every((rule) => rule.allow === "/" && !rule.disallow?.includes("/pricing"))).toBe(true);
  });
});
