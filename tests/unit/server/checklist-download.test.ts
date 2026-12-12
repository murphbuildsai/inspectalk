import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { GET as llms } from "@/app/llms.txt/route";
import { SITE_URL } from "@/lib/site";
import { MOVE_CHECKLIST_PDF, USE_CASES } from "@/lib/use-cases";
import { BUILT_IN_TEMPLATES } from "@/domain/templates";

vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }));
afterEach(() => vi.unstubAllEnvs());

/** The printable move-in & move-out checklist (D-086). */
describe("Checklist download", () => {
  const pdf = readFileSync(join(process.cwd(), "public", MOVE_CHECKLIST_PDF.href)).toString("latin1");

  it("is a PDF that lists every room and item of the built-in move-out template", () => {
    expect(pdf.startsWith("%PDF-")).toBe(true);
    const template = BUILT_IN_TEMPLATES.find((t) => t.name === "Move-out inspection");
    expect(template).toBeDefined();
    for (const room of template!.rooms) {
      expect(pdf, room.name).toContain(`(${room.name}) Tj`);
      for (const item of room.checklist) expect(pdf, `${room.name} › ${item.label}`).toContain(`(${item.label}) Tj`);
    }
  });

  it("is offered on the move-out and move-in checklist pages", () => {
    const withDownload = USE_CASES.filter((u) => u.download).map((u) => u.slug);
    expect(withDownload).toEqual(["move-out-inspection-checklist", "move-in-inspection-checklist"]);
  });

  it("is public to signed-out visitors and listed in llms.txt", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fictional.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-public-key");
    const res = await proxy(new NextRequest(`${SITE_URL}${MOVE_CHECKLIST_PDF.href}`));
    expect(res.headers.get("location")).toBeNull();
    expect(await llms().text()).toContain(`${SITE_URL}${MOVE_CHECKLIST_PDF.href}`);
  });
});
