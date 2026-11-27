import { describe, expect, it } from "vitest";
import {
  createInspection,
  getInspectionSnapshot,
  getProgress,
  recordFinding,
  selectRoom,
  setChecklistStatus,
  setInspectionStatus,
  updateFinding,
  voidFinding,
} from "@/domain/operations";
import { InspectionSchema } from "@/domain/schemas";
import type { Inspection, OperationContext } from "@/domain/types";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";

const T0 = "2026-11-27T12:00:00.000Z";
const ctx = (actor: OperationContext["actor"] = "inspector", now = T0): OperationContext => ({ actor, now });

function ok<T = unknown>(r: { ok: boolean }): { ok: true; inspection: Inspection; value: T; message: string } {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  return r as never;
}

function bathroomWithFinding() {
  const s1 = ok(selectRoom(createInspection(P, ctx()), P, { roomId: "bathroom" }, ctx())).inspection;
  const s2 = ok<{ finding: { id: string } }>(
    recordFinding(s1, P, { description: "Ventilation fan rattles", severity: "minor", checklistItemId: "ventilation" }, ctx("avery")),
  );
  return { inspection: s2.inspection, findingId: s2.value.finding.id };
}

const itemStatus = (i: Inspection, room: string, item: string) =>
  i.rooms.find((r) => r.roomId === room)!.checklist.find((c) => c.itemId === item)!.status;

/** Resolve every item in every room (helper for ready-for-review). */
function resolveAll(start: Inspection): Inspection {
  let insp = start;
  for (const room of P.rooms) {
    insp = ok(selectRoom(insp, P, { roomId: room.id }, ctx())).inspection;
    for (const item of room.checklist) {
      const current = itemStatus(insp, room.id, item.id);
      if (current === "pending") insp = ok(setChecklistStatus(insp, P, { checklistItemId: item.id, status: "satisfactory" }, ctx())).inspection;
    }
  }
  return insp;
}

describe("setChecklistStatus", () => {
  it("marks an item satisfactory in the active room and audits from→to", () => {
    const insp = ok(selectRoom(createInspection(P, ctx()), P, { roomId: "bathroom" }, ctx())).inspection;
    const r = ok(setChecklistStatus(insp, P, { checklistItemId: "toilet", status: "satisfactory" }, ctx("avery")));
    expect(itemStatus(r.inspection, "bathroom", "toilet")).toBe("satisfactory");
    expect(r.inspection.auditLog.at(-1)).toMatchObject({ action: "checklist_status_set", actor: "avery", details: { from: "pending", to: "satisfactory" } });
    expect(() => InspectionSchema.parse(r.inspection)).not.toThrow();
  });

  it("is idempotent (same status → no change)", () => {
    const insp = ok(selectRoom(createInspection(P, ctx()), P, { roomId: "bathroom" }, ctx())).inspection;
    const once = ok(setChecklistStatus(insp, P, { checklistItemId: "toilet", status: "satisfactory" }, ctx())).inspection;
    const twice = ok<{ changed: boolean }>(setChecklistStatus(once, P, { checklistItemId: "toilet", status: "satisfactory" }, ctx()));
    expect(twice.inspection).toBe(once);
    expect(twice.value.changed).toBe(false);
  });

  it("rejects satisfactory/pending for an item with open findings (D-028)", () => {
    const { inspection } = bathroomWithFinding();
    for (const status of ["satisfactory", "pending"]) {
      expect(setChecklistStatus(inspection, P, { checklistItemId: "ventilation", status }, ctx())).toMatchObject({ ok: false, code: "ITEM_HAS_FINDINGS" });
    }
  });

  it("enforces the active-room invariant and validates item ids", () => {
    const insp = ok(selectRoom(createInspection(P, ctx()), P, { roomId: "bathroom" }, ctx())).inspection;
    expect(setChecklistStatus(insp, P, { roomId: "kitchen", checklistItemId: "cabinets", status: "satisfactory" }, ctx())).toMatchObject({ ok: false, code: "ROOM_NOT_ACTIVE" });
    expect(setChecklistStatus(insp, P, { checklistItemId: "cabinets", status: "satisfactory" }, ctx())).toMatchObject({ ok: false, code: "UNKNOWN_CHECKLIST_ITEM" });
    expect(setChecklistStatus(createInspection(P, ctx()), P, { checklistItemId: "toilet", status: "satisfactory" }, ctx())).toMatchObject({ ok: false, code: "NO_ACTIVE_ROOM" });
    expect(setChecklistStatus(insp, P, { checklistItemId: "toilet", status: "great" }, ctx())).toMatchObject({ ok: false, code: "INVALID_INPUT" });
  });
});

describe("updateFinding", () => {
  it("corrects severity and keeps before/after in the audit", () => {
    const { inspection, findingId } = bathroomWithFinding();
    const r = ok<{ finding: { severity: string; updatedAt: string | null } }>(updateFinding(inspection, P, { findingId, severity: "moderate" }, ctx("avery")));
    expect(r.value.finding).toMatchObject({ severity: "moderate", updatedAt: T0 });
    expect(r.inspection.auditLog.at(-1)).toMatchObject({
      action: "finding_updated",
      details: { before: { severity: "minor" }, after: { severity: "moderate" } },
    });
  });

  it("moving a finding to another item recomputes both items", () => {
    const { inspection, findingId } = bathroomWithFinding();
    const r = ok(updateFinding(inspection, P, { findingId, checklistItemId: "vanity-sink" }, ctx()));
    expect(itemStatus(r.inspection, "bathroom", "vanity-sink")).toBe("attention");
    expect(itemStatus(r.inspection, "bathroom", "ventilation")).toBe("pending");
  });

  it("rejects unknown ids, items from another room, empty edits, and voided findings", () => {
    const { inspection, findingId } = bathroomWithFinding();
    expect(updateFinding(inspection, P, { findingId: "fnd-9999", severity: "major" }, ctx())).toMatchObject({ ok: false, code: "UNKNOWN_FINDING" });
    expect(updateFinding(inspection, P, { findingId, checklistItemId: "cabinets" }, ctx())).toMatchObject({ ok: false, code: "UNKNOWN_CHECKLIST_ITEM" });
    expect(updateFinding(inspection, P, { findingId }, ctx())).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    const voided = ok(voidFinding(inspection, P, { findingId, reason: "Recorded by mistake" }, ctx())).inspection;
    expect(updateFinding(voided, P, { findingId, severity: "major" }, ctx())).toMatchObject({ ok: false, code: "FINDING_VOIDED" });
  });

  it("no-op when nothing changes", () => {
    const { inspection, findingId } = bathroomWithFinding();
    const r = ok(updateFinding(inspection, P, { findingId, severity: "minor" }, ctx()));
    expect(r.inspection).toBe(inspection);
  });
});

describe("voidFinding", () => {
  it("keeps the finding, crossed out with reason and actor; item returns to pending", () => {
    const { inspection, findingId } = bathroomWithFinding();
    const r = ok<{ finding: { status: string } }>(voidFinding(inspection, P, { findingId, reason: "Wrong unit" }, ctx("avery")));
    const f = r.inspection.findings.find((x) => x.id === findingId)!;
    expect(f).toMatchObject({ status: "voided", voided: { reason: "Wrong unit", by: "avery", at: T0 } });
    expect(r.inspection.findings).toHaveLength(1); // never erased
    expect(itemStatus(r.inspection, "bathroom", "ventilation")).toBe("pending");
    expect(r.message).toMatch(/back to pending/);
    expect(r.inspection.auditLog.at(-1)).toMatchObject({ action: "finding_voided", details: { reason: "Wrong unit" } });
  });

  it("is idempotent and requires a reason", () => {
    const { inspection, findingId } = bathroomWithFinding();
    expect(voidFinding(inspection, P, { findingId }, ctx())).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    const once = ok(voidFinding(inspection, P, { findingId, reason: "Duplicate" }, ctx())).inspection;
    expect(ok(voidFinding(once, P, { findingId, reason: "Duplicate" }, ctx())).inspection).toBe(once);
  });

  it("a voided finding doesn't block re-recording the same text", () => {
    const { inspection, findingId } = bathroomWithFinding();
    const voided = ok(voidFinding(inspection, P, { findingId, reason: "Re-recording" }, ctx())).inspection;
    const again = ok<{ duplicate: boolean }>(recordFinding(voided, P, { description: "Ventilation fan rattles", severity: "minor", checklistItemId: "ventilation" }, ctx()));
    expect(again.value.duplicate).toBe(false);
  });
});

describe("setInspectionStatus", () => {
  it("refuses ready_for_review while items are pending and lists them", () => {
    const insp = ok(selectRoom(createInspection(P, ctx()), P, { roomId: "kitchen" }, ctx())).inspection;
    const r = setInspectionStatus(insp, P, { status: "ready_for_review" }, ctx("avery"));
    expect(r).toMatchObject({ ok: false, code: "NOT_READY" });
    if (!r.ok) expect(r.message).toMatch(/16 checklist item\(s\) are still pending/);
  });

  it("marks ready when every item is resolved, then locks all edits", () => {
    const done = resolveAll(createInspection(P, ctx()));
    expect(getProgress(done, P)).toMatchObject({ resolved: 16, total: 16, readyForReview: true });
    const ready = ok(setInspectionStatus(done, P, { status: "ready_for_review" }, ctx("avery"))).inspection;
    expect(ready.status).toBe("ready_for_review");
    expect(ready.auditLog.at(-1)).toMatchObject({ action: "status_changed", details: { from: "in_progress", to: "ready_for_review" } });
    expect(recordFinding(ready, P, { description: "Late finding", severity: "minor" }, ctx())).toMatchObject({ ok: false, code: "INSPECTION_LOCKED" });
    expect(setChecklistStatus(ready, P, { checklistItemId: "toilet", status: "attention" }, ctx())).toMatchObject({ ok: false, code: "INSPECTION_LOCKED" });
  });

  it("only the inspector can reopen; Avery cannot", () => {
    const ready = ok(setInspectionStatus(resolveAll(createInspection(P, ctx())), P, { status: "ready_for_review" }, ctx())).inspection;
    expect(setInspectionStatus(ready, P, { status: "in_progress" }, ctx("avery"))).toMatchObject({ ok: false, code: "TRANSITION_NOT_ALLOWED" });
    expect(ok(setInspectionStatus(ready, P, { status: "in_progress" }, ctx("inspector"))).inspection.status).toBe("in_progress");
  });

  it("never allows approval through this operation", () => {
    expect(setInspectionStatus(createInspection(P, ctx()), P, { status: "approved" }, ctx())).toMatchObject({ ok: false, code: "INVALID_INPUT" });
  });
});

describe("backward compatibility and snapshot", () => {
  it("parses inspections saved before Phase 3 (findings without status/voided)", () => {
    const { inspection } = bathroomWithFinding();
    const legacy = JSON.parse(JSON.stringify(inspection));
    for (const f of legacy.findings) {
      delete f.status;
      delete f.voided;
      delete f.updatedAt;
    }
    const parsed = InspectionSchema.parse(legacy);
    expect(parsed.findings[0]).toMatchObject({ status: "active", voided: null, updatedAt: null });
  });

  it("snapshot exposes progress, room completion and finding status", () => {
    const { inspection, findingId } = bathroomWithFinding();
    const voided = ok(voidFinding(inspection, P, { findingId, reason: "Mistake" }, ctx())).inspection;
    const snap = getInspectionSnapshot(voided, P);
    expect(snap.progress).toMatchObject({ resolvedItems: 0, totalItems: 16, readyForReview: false });
    expect(snap.findings[0]).toMatchObject({ status: "voided", voidedReason: "Mistake" });
    expect(snap.rooms.find((r) => r.id === "bathroom")).toMatchObject({ complete: false, openFindingCount: 0 });
  });
});
