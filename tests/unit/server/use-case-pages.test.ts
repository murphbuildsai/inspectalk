import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import sitemap from "@/app/sitemap";
import { GET as llms } from "@/app/llms.txt/route";
import { SITE_URL } from "@/lib/site";
import { USE_CASES, USE_CASE_PATHS } from "@/lib/use-cases";
import { BUILT_IN_TEMPLATES } from "@/domain/templates";
import { metadataForUseCase } from "@/lib/use-case-metadata";

vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }));
afterEach(() => vi.unstubAllEnvs());

/** Use-case landing pages (D-084). */
describe("Use-case pages", () => {
  it("are public to signed-out visitors and crawlers", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fictional.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-public-key");
    for (const path of USE_CASE_PATHS) {
      const res = await proxy(new NextRequest(`${SITE_URL}${path}`));
      expect(res.headers.get("location"), path).toBeNull();
    }
  });

  it("are in the sitemap and llms.txt", async () => {
    const urls = sitemap().map((entry) => entry.url);
    const text = await llms().text();
    for (const path of USE_CASE_PATHS) {
      expect(urls).toContain(`${SITE_URL}${path}`);
      expect(text).toContain(`${SITE_URL}${path}`);
    }
  });

  it("put the search phrase first in the address, title, description, heading and opening sentence", () => {
    for (const u of USE_CASES) {
      const phrase = u.phrase.toLowerCase();
      expect(u.slug).toBe(phrase.replace(/ /g, "-"));
      expect(u.title.toLowerCase().startsWith(phrase), u.title).toBe(true);
      expect(u.description.toLowerCase().startsWith(phrase), u.description).toBe(true);
      expect(u.heading.toLowerCase().startsWith(phrase), u.heading).toBe(true);
      expect(u.intro.toLowerCase().replace(/^an? /, "").startsWith(phrase), u.intro).toBe(true);
      expect(u.title.length, u.title).toBeLessThanOrEqual(50);
    }
  });

  it("have their own canonical address", () => {
    for (const u of USE_CASES) {
      expect(metadataForUseCase(u.slug).alternates?.canonical).toBe(`${SITE_URL}/${u.slug}`);
    }
  });

  it("show the built-in template exactly as the app has it, and real plan prices", () => {
    for (const u of USE_CASES) {
      const template = BUILT_IN_TEMPLATES.find((t) => t.name === u.template.name);
      expect(template, u.template.name).toBeDefined();
      expect(u.template.rooms).toEqual(template!.rooms.map((r) => ({ name: r.name, items: r.checklist.map((i) => i.label) })));
      expect([19, 79, 179]).toContain(u.plan.price);
    }
  });
});
