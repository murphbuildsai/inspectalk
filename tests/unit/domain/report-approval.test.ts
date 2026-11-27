import { describe, expect, it } from "vitest";
import {
  approveInspection,
  createInspection,
  recordFinding,
  selectRoom,
  setChecklistStatus,
  setInspectionStatus,
  voidFinding,
} from "@/domain/operations";
import { buildReport } from "@/domain/report";
import { InspectionSchema } from "@/domain/schemas";
import type { Inspection, OperationContext } from "@/domain/types";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";

const T0 = "2026-11-27T12:00:00.000Z";
const ctx = (actor: OperationContext["actor"] = "inspector"): OperationContext => ({ actor, now: T0 });
const ok = (r: { ok: boolean }) => {
  if (!r.ok) throw new Error(JSON.stringify(r));
  return (r as unknown as { inspection: Inspection }).inspection;
};

/** Finished inspection: kitchen faucet (moderate), bathroom fan (major), one removed finding, all else satisfactory. */
function finished(): Inspection {
  let i = createInspection(P, ctx());
  i = ok(selectRoom(i, P, { roomId: "kitchen" }, ctx()));
  i = ok(recordFinding(i, P, { description: "Faucet is leaking", severity: "moderate", checklistItemId: "sink-faucet" }, ctx("avery")));
  i = ok(recordFinding(i, P, { description: "Recorded by mistake", severity: "minor", checklistItemId: "cabinets" }, ctx("avery")));
  const mistakeId = i.findings.at(-1)!.id;
  i = ok(voidFinding(i, P, { findingId: mistakeId, reason: "Wrong unit" }, ctx("avery")));
  i = ok(selectRoom(i, P, { roomId: "bathroom" }, ctx()));
  i = ok(recordFinding(i, P, { description: "Ventilation fan does not run", severity: "major", checklistItemId: "ventilation" }, ctx("avery")));
  for (const room of P.rooms) {
    i = ok(selectRoom(i, P, { roomId: room.id }, ctx()));
    for (const item of room.checklist) {
      const s = i.rooms.find((r) => r.roomId === room.id)!.checklist.find((c) => c.itemId === item.id)!.status;
      if (s === "pending") i = ok(setChecklistStatus(i, P, { checklistItemId: item.id, status: "satisfactory" }, ctx()));
    }
  }
  return i;
}

describe("buildReport (deterministic, data-only)", () => {
  it("summarizes only recorded facts", () => {
    const r = buildReport(finished(), P);
    expect(r.isDraft).toBe(true);
    expect(r.progress).toEqual({ resolved: 16, total: 16 });
    expect(r.severityCounts).toEqual({ cosmetic: 0, minor: 0, moderate: 1, major: 1 });
    expect(r.summary).toContain("The inspector reported 2 findings: 1 major, 1 moderate.");
    expect(r.summary).toContain("Findings by room: Kitchen (1), Bathroom (1).");
    expect(r.summary).toContain("Major findings: Ventilation fan does not run (Bathroom).");
    expect(r.summary).toContain("1 finding was removed by the inspector and is listed separately.");
    expect(r.removedFindings).toMatchObject([{ description: "Recorded by mistake", reason: "Wrong unit", removedBy: "avery" }]);
    expect(r.rooms.find((x) => x.id === "kitchen")!.findings.map((f) => f.description)).toEqual(["Faucet is leaking"]);
    expect(r.disclaimer).toMatch(/not independently verified/);
  });

  it("is deterministic", () => {
    const i = finished();
    expect(JSON.stringify(buildReport(i, P))).toBe(JSON.stringify(buildReport(i, P)));
  });

  it("lists a few pending items and counts the rest", () => {
    const r = buildReport(createInspection(P, ctx()), P);
    expect(r.summary.at(-1)).toMatch(/^Still pending: .+, and 11 more\.$/);
    expect(r.summary).toContain("No findings were reported.");
  });
});

describe("approveInspection (human only, final)", () => {
  const ready = () => ok(setInspectionStatus(finished(), P, { status: "ready_for_review" }, ctx()));

  it("requires ready_for_review", () => {
    expect(approveInspection(finished(), P, { approverName: "Jenny", confirm: true }, ctx())).toMatchObject({ ok: false, code: "NOT_READY" });
  });

  it("is never available to Avery", () => {
    expect(approveInspection(ready(), P, { approverName: "Avery", confirm: true }, ctx("avery"))).toMatchObject({
      ok: false,
      code: "TRANSITION_NOT_ALLOWED",
    });
  });

  it("requires explicit confirmation and a name", () => {
    expect(approveInspection(ready(), P, { approverName: "Jenny" }, ctx())).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    expect(approveInspection(ready(), P, { approverName: " ", confirm: true }, ctx())).toMatchObject({ ok: false, code: "INVALID_INPUT" });
  });

  it("approves, records who and when, audits, and locks permanently", () => {
    const approved = ok(approveInspection(ready(), P, { approverName: "Jenny", confirm: true }, ctx()));
    expect(approved).toMatchObject({ status: "approved", approval: { approvedBy: "Jenny", approvedAt: T0 } });
    expect(approved.auditLog.at(-1)).toMatchObject({ action: "report_approved", actor: "inspector" });
    expect(() => InspectionSchema.parse(approved)).not.toThrow();
    expect(buildReport(approved, P)).toMatchObject({ isDraft: false, approval: { approvedBy: "Jenny" } });
    expect(setInspectionStatus(approved, P, { status: "in_progress" }, ctx())).toMatchObject({ ok: false, code: "INSPECTION_LOCKED" });
    expect(recordFinding(approved, P, { description: "Late", severity: "minor" }, ctx())).toMatchObject({ ok: false, code: "INSPECTION_LOCKED" });
    expect(approveInspection(approved, P, { approverName: "Jenny", confirm: true }, ctx())).toMatchObject({ ok: false, code: "INSPECTION_LOCKED" });
  });

  it("legacy inspections (no approval field) load with approval null", () => {
    const legacy = JSON.parse(JSON.stringify(createInspection(P, ctx())));
    delete legacy.approval;
    expect(InspectionSchema.parse(legacy).approval).toBeNull();
  });
});
