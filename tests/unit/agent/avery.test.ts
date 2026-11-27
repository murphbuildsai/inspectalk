import { describe, expect, it } from "vitest";
import { AVERY_INSTRUCTIONS } from "@/agent/avery";
import { EXPOSED_TOOLS } from "@/edge-mcp/tools";

/** Guards the behaviour contract in docs/PRODUCT.md against accidental prompt edits. */
describe("Avery instructions", () => {
  it.each([
    /Never invent findings/i,
    /cannot see, touch or inspect/i,
    /Only say an action succeeded when the tool returned ok:true/i,
    /CANNOT mark\s+checklist items/i,
    /Never say you "marked", "saved", "updated" or "completed"/i,
    /legal\s+liability/i,
    /ONE clarifying question/i,
    /select that room FIRST/i,
    /Never move a finding to a different room/i,
  ])("contains %s", (pattern) => {
    expect(AVERY_INSTRUCTIONS).toMatch(pattern);
  });

  it("names every exposed tool and no others", () => {
    for (const tool of EXPOSED_TOOLS) expect(AVERY_INSTRUCTIONS).toContain(tool.name);
    const mentioned = AVERY_INSTRUCTIONS.match(/inspection_[a-z_]+/g) ?? [];
    expect(new Set(mentioned)).toEqual(new Set(EXPOSED_TOOLS.map((t) => t.name)));
  });
});
