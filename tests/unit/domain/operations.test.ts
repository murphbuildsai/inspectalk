import { describe, expect, it } from "vitest";
import {
  DUPLICATE_WINDOW_MS,
  createInspection,
  getInspectionSnapshot,
  recordFinding,
  selectRoom,
} from "@/domain/operations";
import { InspectionSchema } from "@/domain/schemas";
import type { Inspection, OperationContext } from "@/domain/types";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";

const T0 = "2026-11-26T12:00:00.000Z";
const ctx = (actor: OperationContext["actor"] = "inspector", now = T0): OperationContext => ({ actor, now });
const fresh = () => createInspection(P, ctx());

function ok<T>(r: { ok: boolean } & Partial<{ inspection: Inspection; value: T }>) {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  return r as { ok: true; inspection: Inspection; value: T; message: string };
}

describe("Westbrook Residence fixture", () => {
  it("has the four required rooms, each with a checklist, and is fictional", () => {
    expect(P.rooms.map((r) => r.id)).toEqual(["living-room", "kitchen", "bedroom", "bathroom"]);
    expect(P.rooms.every((r) => r.checklist.length > 0)).toBe(true);
    expect(P.isFictional).toBe(true);
  });

  it("creates a schema-valid inspection", () => {
    expect(() => InspectionSchema.parse(fresh())).not.toThrow();
  });
});

describe("selectRoom", () => {
  it("selects a valid room, starts the inspection and audits it", () => {
    const r = ok(selectRoom(fresh(), P, { roomId: "kitchen" }, ctx("avery")));
    expect(r.inspection.activeRoomId).toBe("kitchen");
    expect(r.inspection.status).toBe("in_progress");
    expect(r.inspection.auditLog.at(-1)).toMatchObject({ action: "room_selected", actor: "avery", roomId: "kitchen" });
    expect(() => InspectionSchema.parse(r.inspection)).not.toThrow();
  });

  it("is idempotent: re-selecting the active room changes nothing", () => {
    const first = ok(selectRoom(fresh(), P, { roomId: "kitchen" }, ctx()));
    const second = ok<{ changed: boolean }>(selectRoom(first.inspection, P, { roomId: "kitchen" }, ctx()));
    expect(second.inspection).toBe(first.inspection);
    expect(second.value.changed).toBe(false);
  });

  it.each([{ roomId: "garage" }, { roomId: "" }, {}, { room: "kitchen" }, null, "kitchen"])(
    "rejects invalid input %j without mutating",
    (input) => {
      const insp = fresh();
      const r = selectRoom(insp, P, input, ctx());
      expect(r.ok).toBe(false);
      if (!r.ok) expect(["UNKNOWN_ROOM", "INVALID_INPUT"]).toContain(r.code);
    },
  );

  it("rejects unknown room with UNKNOWN_ROOM", () => {
    const r = selectRoom(fresh(), P, { roomId: "garage" }, ctx());
    expect(r).toMatchObject({ ok: false, code: "UNKNOWN_ROOM" });
  });
});

describe("recordFinding", () => {
  const kitchen = () => ok(selectRoom(fresh(), P, { roomId: "kitchen" }, ctx())).inspection;

  it("records a structured finding in the active room (the 'scratched cabinet door' case)", () => {
    const r = ok<{ finding: { id: string } }>(
      recordFinding(
        kitchen(),
        P,
        { description: "Scratched cabinet door", severity: "minor", checklistItemId: "cabinets" },
        ctx("avery"),
      ),
    );
    const finding = r.inspection.findings[0]!;
    expect(finding).toMatchObject({
      roomId: "kitchen",
      checklistItemId: "cabinets",
      description: "Scratched cabinet door",
      severity: "minor",
      basis: "reported_by_inspector",
      recordedBy: "avery",
    });
    expect(finding.id).toBe("fnd-0002"); // deterministic: sequence 1 was the room selection
    const cabinets = r.inspection.rooms.find((x) => x.roomId === "kitchen")!.checklist.find((c) => c.itemId === "cabinets");
    expect(cabinets!.status).toBe("attention");
    expect(r.inspection.auditLog.at(-1)).toMatchObject({ action: "finding_recorded", findingId: finding.id });
    expect(() => InspectionSchema.parse(r.inspection)).not.toThrow();
  });

  it("requires an active room, even when roomId is passed", () => {
    expect(recordFinding(fresh(), P, { description: "Stain on carpet", severity: "minor" }, ctx())).toMatchObject({
      ok: false,
      code: "NO_ACTIVE_ROOM",
    });
    expect(
      recordFinding(fresh(), P, { roomId: "bedroom", description: "Stain on carpet", severity: "minor" }, ctx()),
    ).toMatchObject({ ok: false, code: "NO_ACTIVE_ROOM" });
  });

  it("records only in the active room: a different roomId is rejected without mutation (live run 4)", () => {
    const bedroom = ok(selectRoom(fresh(), P, { roomId: "bedroom" }, ctx())).inspection;
    const r = recordFinding(
      bedroom,
      P,
      { roomId: "bathroom", description: "Closet door broken", severity: "moderate" },
      ctx("avery"),
    );
    expect(r).toMatchObject({ ok: false, code: "ROOM_NOT_ACTIVE" });
    if (!r.ok) expect(r.message).toMatch(/active room is Bedroom.*Bathroom.*inspection_select_room/);
  });

  it("accepts a roomId that matches the active room", () => {
    const bedroom = ok(selectRoom(fresh(), P, { roomId: "bedroom" }, ctx())).inspection;
    const r = ok(recordFinding(bedroom, P, { roomId: "bedroom", description: "Stain on carpet", severity: "minor" }, ctx()));
    expect(r.inspection.findings[0]!.roomId).toBe("bedroom");
  });

  it.each([
    [{ description: "Chipped tile", severity: "catastrophic" }, "INVALID_INPUT"],
    [{ description: "Chipped tile", severity: "MINOR" }, "INVALID_INPUT"],
    [{ description: "", severity: "minor" }, "INVALID_INPUT"],
    [{ description: "x".repeat(281), severity: "minor" }, "INVALID_INPUT"],
    [{ description: "Chipped tile" }, "INVALID_INPUT"],
    [{ description: "Chipped tile", severity: "minor", extra: "field" }, "INVALID_INPUT"],
    [{ roomId: "garage", description: "Chipped tile", severity: "minor" }, "UNKNOWN_ROOM"],
    [{ roomId: "bathroom", description: "Chipped tile", severity: "minor" }, "ROOM_NOT_ACTIVE"],
    [{ description: "Chipped tile", severity: "minor", checklistItemId: "toilet" }, "UNKNOWN_CHECKLIST_ITEM"],
  ])("rejects %j with %s and does not mutate", (input, code) => {
    const before = kitchen();
    const r = recordFinding(before, P, input, ctx());
    expect(r).toMatchObject({ ok: false, code });
  });

  it("prevents duplicate mutations from a repeated identical call within the window", () => {
    const input = { description: "Scratched cabinet door", severity: "minor" };
    const first = ok(recordFinding(kitchen(), P, input, ctx("avery")));
    const repeat = ok<{ duplicate: boolean }>(
      recordFinding(first.inspection, P, { description: "  scratched cabinet door. ", severity: "minor" }, ctx("avery", "2026-11-26T12:00:30.000Z")),
    );
    expect(repeat.value.duplicate).toBe(true);
    expect(repeat.inspection).toBe(first.inspection);
    expect(repeat.inspection.findings).toHaveLength(1);
  });

  it("allows the same finding again after the duplicate window", () => {
    const input = { description: "Scratched cabinet door", severity: "minor" };
    const first = ok(recordFinding(kitchen(), P, input, ctx()));
    const later = new Date(Date.parse(T0) + DUPLICATE_WINDOW_MS + 1).toISOString();
    const second = ok(recordFinding(first.inspection, P, input, ctx("inspector", later)));
    expect(second.inspection.findings).toHaveLength(2);
  });

  it("treats a different severity as a different finding", () => {
    const first = ok(recordFinding(kitchen(), P, { description: "Scratched cabinet door", severity: "minor" }, ctx()));
    const second = ok(recordFinding(first.inspection, P, { description: "Scratched cabinet door", severity: "moderate" }, ctx()));
    expect(second.inspection.findings).toHaveLength(2);
  });

  it("refuses edits once the inspection is locked", () => {
    const locked = { ...kitchen(), status: "ready_for_review" as const };
    expect(recordFinding(locked, P, { description: "Late finding", severity: "minor" }, ctx())).toMatchObject({
      ok: false,
      code: "INSPECTION_LOCKED",
    });
  });

  it("is pure: never mutates its input", () => {
    const before = kitchen();
    const frozen = JSON.stringify(before);
    recordFinding(before, P, { description: "Scratched cabinet door", severity: "minor" }, ctx());
    expect(JSON.stringify(before)).toBe(frozen);
  });
});

describe("getInspectionSnapshot", () => {
  it("exposes active room, checklist ids and findings", () => {
    const s1 = ok(selectRoom(fresh(), P, { roomId: "kitchen" }, ctx())).inspection;
    const s2 = ok(recordFinding(s1, P, { description: "Scratched cabinet door", severity: "minor" }, ctx())).inspection;
    const snap = getInspectionSnapshot(s2, P);
    expect(snap.activeRoom).toEqual({ id: "kitchen", name: "Kitchen" });
    expect(snap.rooms.find((r) => r.id === "kitchen")!.checklist.map((c) => c.id)).toContain("cabinets");
    expect(snap.findings).toHaveLength(1);
    expect(snap.validSeverities).toEqual(["cosmetic", "minor", "moderate", "major"]);
  });
});
