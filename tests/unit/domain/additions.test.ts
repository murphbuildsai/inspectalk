import { describe, expect, it } from "vitest";
import { slugify, tidyLabel, uniqueId, withAdditions } from "@/domain/additions";
import { applyOperation, type OperationName } from "@/domain/backend";
import { createInspection, getInspectionSnapshot, getProgress, MAX_ADDED_ROOMS } from "@/domain/operations";
import { buildReport } from "@/domain/report";
import { InspectionSchema } from "@/domain/schemas";
import type { Actor, Inspection, OperationResult } from "@/domain/types";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";

/** Rooms and checklist items added during an inspection (D-052), through the real dispatch path. */

const T0 = "2026-11-27T12:00:00.000Z";
const run = (i: Inspection, op: OperationName, input: unknown, actor: Actor = "avery") => applyOperation(i, P, { op, input, actor }, T0);

function ok<T = unknown>(r: OperationResult<unknown>): { inspection: Inspection; value: T; message: string } {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  return r as never;
}
const fresh = () => createInspection(P, { actor: "inspector", now: T0 });
const bedroom = () => ok(run(fresh(), "selectRoom", { roomId: "bedroom" })).inspection;

describe("helpers", () => {
  it("slugify, tidyLabel and uniqueId", () => {
    expect(slugify("Closet door!", "item")).toBe("closet-door");
    expect(slugify("!!!", "item")).toBe("item");
    expect(tidyLabel("  closet   door. ")).toBe("Closet door");
    expect(uniqueId("closet", ["closet", "closet-2"])).toBe("closet-3");
  });

  it("withAdditions is a no-op without additions and idempotent with them", () => {
    expect(withAdditions(P, fresh())).toBe(P);
    const i = ok(run(bedroom(), "addChecklistItem", { label: "Closet door" })).inspection;
    const once = withAdditions(P, i);
    expect(withAdditions(once, i)).toEqual(once);
  });
});

describe("addChecklistItem", () => {
  it("adds a pending item to the active room, audited, visible to Avery's snapshot", () => {
    const r = ok<{ item: { id: string; label: string } }>(run(bedroom(), "addChecklistItem", { label: "closet door" }));
    expect(r.value.item).toEqual({ id: "closet-door", label: "Closet door" });
    expect(r.message).toBe('Added "Closet door" to the Bedroom checklist (pending).');
    expect(r.inspection.customItems).toMatchObject([{ roomId: "bedroom", id: "closet-door", addedBy: "avery" }]);
    expect(r.inspection.auditLog.at(-1)).toMatchObject({ action: "checklist_item_added", actor: "avery", roomId: "bedroom" });
    const snap = getInspectionSnapshot(r.inspection, P);
    expect(snap.rooms.find((x) => x.id === "bedroom")!.checklist.at(-1)).toEqual({
      id: "closet-door",
      label: "Closet door",
      status: "pending",
      added: true,
    });
    expect(InspectionSchema.parse(r.inspection)).toEqual(r.inspection);
  });

  it("the new item counts toward ready-for-review and can be set and given findings", () => {
    let i = ok(run(bedroom(), "addChecklistItem", { label: "Closet door" })).inspection;
    expect(getProgress(i, P).total).toBe(17);
    i = ok(run(i, "recordFinding", { description: "Closet door off its track", severity: "minor", checklistItemId: "closet-door" })).inspection;
    expect(getInspectionSnapshot(i, P).rooms.find((x) => x.id === "bedroom")!.checklist.at(-1)!.status).toBe("attention");
    const report = buildReport(i, P);
    expect(report.rooms.find((x) => x.id === "bedroom")!.items.at(-1)).toMatchObject({ label: "Closet door", added: true, status: "attention" });
  });

  it("rejects duplicates of existing items, other rooms, no active room and locked inspections", () => {
    expect(run(bedroom(), "addChecklistItem", { label: "the closet" })).toMatchObject({ ok: false, code: "ITEM_EXISTS" });
    expect(run(bedroom(), "addChecklistItem", { roomId: "kitchen", label: "Pantry" })).toMatchObject({ ok: false, code: "ROOM_NOT_ACTIVE" });
    expect(run(bedroom(), "addChecklistItem", { roomId: "garage", label: "Door" })).toMatchObject({ ok: false, code: "UNKNOWN_ROOM" });
    expect(run(fresh(), "addChecklistItem", { label: "Closet door" })).toMatchObject({ ok: false, code: "NO_ACTIVE_ROOM" });
    expect(run({ ...bedroom(), status: "ready_for_review" }, "addChecklistItem", { label: "Closet door" })).toMatchObject({
      ok: false,
      code: "INSPECTION_LOCKED",
    });
    expect(run(bedroom(), "addChecklistItem", { label: "x" })).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    expect(run(bedroom(), "addChecklistItem", { label: "Door", script: "alert(1)" })).toMatchObject({ ok: false, code: "INVALID_INPUT" });
  });
});

describe("addRoom", () => {
  it("adds a room with the named items, makes it active, and it works like any room", () => {
    const r = ok<{ room: { id: string; checklist: { id: string; label: string }[] } }>(
      run(fresh(), "addRoom", { name: "laundry room", items: ["Washer hookup", "dryer vent", "Washer hookup"] }),
    );
    expect(r.value.room.id).toBe("laundry-room");
    expect(r.value.room.checklist.map((c) => c.label)).toEqual(["Washer hookup", "Dryer vent"]);
    expect(r.inspection).toMatchObject({ activeRoomId: "laundry-room", status: "in_progress" });
    expect(r.inspection.auditLog.at(-1)).toMatchObject({ action: "room_added", roomId: "laundry-room" });

    const f = ok(run(r.inspection, "recordFinding", { description: "Dryer vent is crushed", severity: "moderate", checklistItemId: "dryer-vent" }));
    expect(f.inspection.findings[0]).toMatchObject({ roomId: "laundry-room", checklistItemId: "dryer-vent" });
    const back = ok(run(f.inspection, "selectRoom", { roomId: "kitchen" }));
    expect(ok(run(back.inspection, "selectRoom", { roomId: "laundry-room" })).inspection.activeRoomId).toBe("laundry-room");

    const report = buildReport(f.inspection, P);
    expect(report.rooms.at(-1)).toMatchObject({ name: "Laundry room", added: true });
    expect(getProgress(f.inspection, P).total).toBe(18);
  });

  it("without named items gets one General condition item (never an invented list)", () => {
    const r = ok<{ room: { checklist: { label: string }[] } }>(run(fresh(), "addRoom", { name: "Balcony" }));
    expect(r.value.room.checklist.map((c) => c.label)).toEqual(["General condition"]);
  });

  it("rejects existing rooms, too many rooms, locked inspections and bad input", () => {
    expect(run(fresh(), "addRoom", { name: "Kitchen" })).toMatchObject({ ok: false, code: "ROOM_EXISTS" });
    let i = fresh();
    for (let n = 1; n <= MAX_ADDED_ROOMS; n += 1) i = ok(run(i, "addRoom", { name: `Storage ${n}` })).inspection;
    expect(run(i, "addRoom", { name: "Attic" })).toMatchObject({ ok: false, code: "LIMIT_REACHED" });
    expect(run({ ...fresh(), status: "approved" }, "addRoom", { name: "Attic" })).toMatchObject({ ok: false, code: "INSPECTION_LOCKED" });
    expect(run(fresh(), "addRoom", { name: "Attic", items: Array(13).fill("Item") })).toMatchObject({ ok: false, code: "INVALID_INPUT" });
  });

  it("inspections saved before additions existed still load (defaults)", () => {
    const { customRooms, customItems, ...legacy } = fresh();
    void customRooms;
    void customItems;
    expect(InspectionSchema.parse(legacy)).toMatchObject({ customRooms: [], customItems: [] });
  });
});
