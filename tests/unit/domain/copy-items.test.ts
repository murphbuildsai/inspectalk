import { describe, expect, it } from "vitest";
import { applyOperation, type OperationName } from "@/domain/backend";
import { createInspection, getProgress } from "@/domain/operations";
import { InspectionSchema } from "@/domain/schemas";
import type { Actor, Inspection, OperationResult } from "@/domain/types";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";
import { NO_CHANGE_INSTRUCTION, toToolResult } from "@/edge-mcp/tools/_shared";

/** Copying a room's checklist and adding several items at once (D-060), from live session 6373f245. */

const T0 = "2026-11-28T12:00:00.000Z";
const run = (i: Inspection, op: OperationName, input: unknown, actor: Actor = "avery") => applyOperation(i, P, { op, input, actor }, T0);
function ok<T = unknown>(r: OperationResult<unknown>): { inspection: Inspection; value: T; message: string } {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  return r as never;
}
const fresh = () => createInspection(P, { actor: "inspector", now: T0 });
const labelsOf = (i: Inspection, roomId: string) => getProgress(i, P).rooms.find((r) => r.roomId === roomId);
const items = (i: Inspection, roomId: string) => i.customItems.filter((c) => c.roomId === roomId).map((c) => c.label);
const BEDROOM = ["Walls & paint", "Flooring", "Closet & doors", "Windows & blinds"];

describe("addRoom with copyItemsFrom", () => {
  it("'add a second bedroom like the first' gets the bedroom's items, no placeholder, audited with the source", () => {
    const r = ok(run(fresh(), "addRoom", { name: "Second bedroom", copyItemsFrom: "bedroom" }));
    expect(items(r.inspection, "second-bedroom")).toEqual(BEDROOM);
    expect(r.inspection.activeRoomId).toBe("second-bedroom");
    expect(r.inspection.auditLog.at(-1)).toMatchObject({ action: "room_added", details: { copiedFrom: "bedroom" } });
    expect(r.inspection.auditLog.at(-1)!.summary).toContain("copied from Bedroom");
    expect(InspectionSchema.parse(r.inspection)).toEqual(r.inspection);
  });

  it("combines copied and named items without duplicates; rejects an unknown source and the 12-item cap", () => {
    const r = ok(run(fresh(), "addRoom", { name: "Guest room", copyItemsFrom: "bedroom", items: ["Ceiling fan", "flooring"] }));
    expect(items(r.inspection, "guest-room")).toEqual([...BEDROOM, "Ceiling fan"]);
    expect(run(fresh(), "addRoom", { name: "Den", copyItemsFrom: "garage" })).toMatchObject({ ok: false, code: "UNKNOWN_ROOM" });
    const many = Array.from({ length: 9 }, (_, n) => `Item number ${n}`);
    expect(run(fresh(), "addRoom", { name: "Den", copyItemsFrom: "bedroom", items: many })).toMatchObject({ ok: false, code: "LIMIT_REACHED" });
  });
});

describe("addChecklistItem with labels or copyItemsFrom", () => {
  const withSecondBedroom = () => ok(run(fresh(), "addRoom", { name: "Second bedroom" })).inspection; // gets "General condition"

  it("the live case: room already added, then 'same items as the first bedroom' replaces the unused placeholder", () => {
    const i = withSecondBedroom();
    expect(items(i, "second-bedroom")).toEqual(["General condition"]);
    const r = ok<{ items: unknown[]; replacedPlaceholder: boolean }>(run(i, "addChecklistItem", { copyItemsFrom: "bedroom" }));
    expect(items(r.inspection, "second-bedroom")).toEqual(BEDROOM);
    expect(r.value.replacedPlaceholder).toBe(true);
    expect(r.message).toContain('"General condition" was replaced');
    expect(labelsOf(r.inspection, "second-bedroom")).toMatchObject({ total: 4, resolved: 0 });
    expect(r.inspection.auditLog.filter((e) => e.action === "checklist_item_added")).toHaveLength(4);
    expect(InspectionSchema.parse(r.inspection)).toEqual(r.inspection);
  });

  it("keeps the placeholder once it has been used (status set or a finding on it)", () => {
    let i = withSecondBedroom();
    i = ok(run(i, "setChecklistStatus", { checklistItemId: "general-condition", status: "satisfactory" })).inspection;
    const r = ok<{ replacedPlaceholder: boolean }>(run(i, "addChecklistItem", { labels: ["Ceiling fan"] }));
    expect(r.value.replacedPlaceholder).toBe(false);
    expect(items(r.inspection, "second-bedroom")).toEqual(["General condition", "Ceiling fan"]);
  });

  it("never touches base rooms' items; skips ones that exist; fails only when nothing is new", () => {
    let i = ok(run(fresh(), "selectRoom", { roomId: "bedroom" })).inspection;
    const r = ok<{ skipped: string[] }>(run(i, "addChecklistItem", { labels: ["Ceiling fan", "flooring", "Smoke detector"] }));
    expect(items(r.inspection, "bedroom")).toEqual(["Ceiling fan", "Smoke detector"]);
    expect(r.value.skipped).toEqual(["Flooring"]);
    i = r.inspection;
    expect(run(i, "addChecklistItem", { labels: ["Flooring", "Ceiling fan"] })).toMatchObject({ ok: false, code: "ITEM_EXISTS" });
    expect(run(i, "addChecklistItem", { copyItemsFrom: "bedroom" })).toMatchObject({ ok: false, code: "INVALID_INPUT" }); // itself
  });

  it("takes exactly one of label, labels or copyItemsFrom", () => {
    const i = withSecondBedroom();
    expect(run(i, "addChecklistItem", {})).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    expect(run(i, "addChecklistItem", { label: "Fan", copyItemsFrom: "bedroom" })).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    expect(ok(run(i, "addChecklistItem", { label: "Ceiling fan" })).message).toBe(
      'Added "Ceiling fan" to the Second bedroom checklist (pending). "General condition" was replaced.',
    );
  });
});

describe("repeated calls (live session 9b07d07e)", () => {
  it("a call that changes nothing tells Avery not to announce it again; real changes carry no such hint", () => {
    let i = ok(run(fresh(), "selectRoom", { roomId: "kitchen" })).inspection;
    const first = run(i, "setChecklistStatus", { checklistItemId: "countertops", status: "satisfactory" });
    i = ok(first).inspection;
    const again = run(i, "setChecklistStatus", { checklistItemId: "countertops", status: "satisfactory" });
    const text = (r: OperationResult<unknown>) => JSON.parse((toToolResult(r).content[0] as { text: string }).text);
    expect(text(first).instruction).toBeUndefined();
    expect(text(again)).toMatchObject({ ok: true, result: { changed: false }, instruction: NO_CHANGE_INSTRUCTION });
  });
});
