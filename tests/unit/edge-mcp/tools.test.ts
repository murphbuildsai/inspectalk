// @vitest-environment jsdom
/**
 * Integration test against the REAL @napster-corp/edge-mcp polyfill (no network,
 * no Napster account): registers SiteScribe's surface on document.modelContext and
 * drives it through the same consumer API the Napster Web SDK uses.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureEdgeMcpRegistered } from "@/edge-mcp";
import { EXPOSED_TOOLS } from "@/edge-mcp/tools";
import { inspectionService } from "@/services/inspection-service";

const EXPECTED_TOOLS = [
  "inspection_add_checklist_item",
  "inspection_add_room",
  "inspection_caption_photo",
  "inspection_get_report_summary",
  "inspection_get_state",
  "inspection_mark_ready_for_review",
  "inspection_record_finding",
  "inspection_select_room",
  "inspection_set_checklist_status",
  "inspection_update_finding",
  "inspection_void_finding",
];

async function call(name: string, args: unknown) {
  const tools = await document.modelContext.getTools();
  const tool = tools.find((t) => t.name === name);
  if (!tool) throw new Error(`tool ${name} not registered`);
  const raw = await document.modelContext.executeTool(tool, JSON.stringify(args));
  return JSON.parse(JSON.parse(raw!).content[0].text) as Record<string, unknown>;
}

beforeAll(() => {
  ensureEdgeMcpRegistered();
  ensureEdgeMcpRegistered(); // second call must be a no-op (StrictMode / HMR safety)
});

beforeEach(() => inspectionService.reset());

describe("Edge MCP registration", () => {
  it("registers exactly the approved tools, once, with descriptions and schemas", async () => {
    const tools = await document.modelContext.getTools();
    expect(tools.map((t) => t.name).sort()).toEqual(EXPECTED_TOOLS);
    for (const t of tools) {
      expect(t.description.length).toBeGreaterThan(20);
      const schema = JSON.parse(t.inputSchema ?? "{}");
      expect(schema.type).toBe("object");
      expect(schema.additionalProperties).toBe(false);
    }
  });

  it("uses provider-safe tool names", () => {
    for (const t of EXPOSED_TOOLS) expect(t.name).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
  });

  it("marks only get_state read-only, and only void + ready-for-review destructive (confirm first)", () => {
    const byName = Object.fromEntries(EXPOSED_TOOLS.map((t) => [t.name, t.annotations ?? {}]));
    expect(Object.entries(byName).filter(([, a]) => a.readOnlyHint).map(([n]) => n).sort()).toEqual([
      "inspection_get_report_summary",
      "inspection_get_state",
    ]);
    expect(
      Object.entries(byName)
        .filter(([, a]) => a.destructiveHint)
        .map(([n]) => n)
        .sort(),
    ).toEqual(["inspection_mark_ready_for_review", "inspection_void_finding"]);
  });

  it("exposes the inspection resource", async () => {
    expect(document.modelContext.getResources().map((r) => r.uri)).toContain("state://inspection");
    await inspectionService.selectRoom({ roomId: "bathroom" }, "inspector", "manual-ui");
    const value = (await document.modelContext.readResource("state://inspection")) as { activeRoom: { id: string } };
    expect(value.activeRoom.id).toBe("bathroom");
  });
});

describe("hot-update safety", () => {
  it("replaces a stale registration left by older code instead of keeping it", async () => {
    type Reg = { controller: AbortController; unregisterResources: () => void; source: Record<string, unknown> };
    const g = globalThis as Record<string, unknown>;
    const live = g.__SITESCRIBE_EDGE_MCP__ as Reg;
    const currentSource = live.source;
    const aborted = vi.fn();
    live.controller.signal.addEventListener("abort", aborted);
    const realUnregister = live.unregisterResources;
    const unregistered = vi.fn(realUnregister);
    // Make the LIVE registration look like it came from a previous module version.
    g.__SITESCRIBE_EDGE_MCP__ = {
      ...live,
      unregisterResources: unregistered,
      source: { registerTools: () => {}, registerResources: () => () => {} },
    };
    ensureEdgeMcpRegistered();
    expect(aborted).toHaveBeenCalledTimes(1);
    expect(unregistered).toHaveBeenCalledTimes(1);
    expect(document.modelContext.getResources().map((r) => r.uri)).toContain("state://inspection");
    const tools = await document.modelContext.getTools();
    expect(tools.map((t) => t.name).sort()).toEqual(EXPECTED_TOOLS);
    expect((g.__SITESCRIBE_EDGE_MCP__ as Reg).source).toEqual(currentSource);
  });
});

describe("resource push policy", () => {
  it("pushes manual changes but not echoes of Avery's own tool calls", async () => {
    const pushes: unknown[] = [];
    const unsubscribe = document.modelContext.subscribeResource("state://inspection", (u) => pushes.push(u.value));
    await call("inspection_select_room", { roomId: "kitchen" });
    await call("inspection_record_finding", { description: "Scratched cabinet door", severity: "minor" });
    await new Promise((r) => setTimeout(r, 20));
    expect(pushes).toHaveLength(0);

    await inspectionService.selectRoom({ roomId: "bedroom" }, "inspector", "manual-ui");
    await vi.waitFor(() => expect(pushes).toHaveLength(1));
    expect(pushes[0]).toMatchObject({ activeRoom: { id: "bedroom" }, findings: [{ description: "Scratched cabinet door" }] });
    unsubscribe();
  });
});

describe("tool execution drives the real inspection engine", () => {
  it("'Let's inspect the kitchen' → inspection_select_room selects the kitchen", async () => {
    const res = await call("inspection_select_room", { roomId: "kitchen" });
    expect(res).toMatchObject({ ok: true, result: { roomId: "kitchen" } });
    expect(inspectionService.getState().inspection.activeRoomId).toBe("kitchen");
  });

  it("'Record a scratched cabinet door as minor damage' → structured finding", async () => {
    await call("inspection_select_room", { roomId: "kitchen" });
    const res = await call("inspection_record_finding", {
      description: "Scratched cabinet door",
      severity: "minor",
      checklistItemId: "cabinets",
    });
    expect(res).toMatchObject({ ok: true, result: { severity: "minor", roomId: "kitchen", duplicateIgnored: false } });
    const [finding] = inspectionService.getState().inspection.findings;
    expect(finding).toMatchObject({ recordedBy: "avery", basis: "reported_by_inspector" });
  });

  it("repeated tool execution does not duplicate the finding", async () => {
    await call("inspection_select_room", { roomId: "kitchen" });
    const args = { description: "Scratched cabinet door", severity: "minor" };
    await call("inspection_record_finding", args);
    const again = await call("inspection_record_finding", args);
    expect(again).toMatchObject({ ok: true, result: { duplicateIgnored: true } });
    expect(inspectionService.getState().inspection.findings).toHaveLength(1);
  });

  it("rejects invalid severity safely with ok:false (engine-level validation)", async () => {
    await call("inspection_select_room", { roomId: "kitchen" });
    // The polyfill may reject schema-invalid args itself; either way nothing is recorded.
    let res: Record<string, unknown> | null = null;
    try {
      res = await call("inspection_record_finding", { description: "Broken hinge", severity: "catastrophic" });
    } catch {
      res = null;
    }
    if (res) expect(res).toMatchObject({ ok: false, error: "INVALID_INPUT" });
    expect(inspectionService.getState().inspection.findings).toHaveLength(0);
  });

  it("rejects an invalid room reference", async () => {
    let res: Record<string, unknown> | null = null;
    try {
      res = await call("inspection_select_room", { roomId: "garage" });
    } catch {
      res = null;
    }
    if (res) expect(res).toMatchObject({ ok: false });
    expect(inspectionService.getState().inspection.activeRoomId).toBeNull();
  });

  it("calls the engine directly when the polyfill is bypassed (defense in depth)", async () => {
    const tool = EXPOSED_TOOLS.find((t) => t.name === "inspection_record_finding")!;
    const out = await tool.execute({ roomId: "kitchen", description: "Broken hinge", severity: "catastrophic" });
    expect(JSON.parse(out.content[0]!.text!)).toMatchObject({ ok: false, error: "INVALID_INPUT" });
    const sneaky = await tool.execute({ roomId: "kitchen", description: "Broken hinge", severity: "minor", script: "alert(1)" });
    expect(JSON.parse(sneaky.content[0]!.text!)).toMatchObject({ ok: false });
  });

  it("rejects a finding for a room that is not active (must select first)", async () => {
    await call("inspection_select_room", { roomId: "bedroom" });
    const res = await call("inspection_record_finding", { roomId: "bathroom", description: "Closet door broken", severity: "moderate" });
    expect(res).toMatchObject({ ok: false, error: "ROOM_NOT_ACTIVE" });
    expect(inspectionService.getState().inspection.findings).toHaveLength(0);
  });

  it("manual UI and agent tool produce identical findings through the same engine", async () => {
    await inspectionService.selectRoom({ roomId: "kitchen" }, "inspector", "manual-ui");
    await inspectionService.recordFinding({ roomId: "kitchen", description: "Cracked tile", severity: "moderate" }, "inspector", "manual-ui");
    await call("inspection_select_room", { roomId: "bedroom" });
    await call("inspection_record_finding", { roomId: "bedroom", description: "Cracked tile", severity: "moderate" });
    const [manual, agent] = inspectionService.getState().inspection.findings;
    const strip = (f: Record<string, unknown>) => {
      const { id, recordedBy, recordedAt, roomId, ...rest } = f;
      void id; void recordedBy; void recordedAt; void roomId;
      return rest;
    };
    expect(strip(manual!)).toEqual(strip(agent!));
    expect(manual!.recordedBy).toBe("inspector");
    expect(agent!.recordedBy).toBe("avery");
    const channels = inspectionService.getState().activity.map((a) => a.channel);
    expect(channels).toEqual(expect.arrayContaining(["manual-ui", "agent-tool"]));
  });

  it("get_state returns the authoritative snapshot", async () => {
    await inspectionService.selectRoom({ roomId: "living-room" }, "inspector", "manual-ui");
    const res = await call("inspection_get_state", {});
    expect(res).toMatchObject({ ok: true, state: { activeRoom: { id: "living-room" } } });
  });
});
