import { describe, expect, it } from "vitest";
import { applyOperation, type OperationName } from "@/domain/backend";
import { createInspection, getInspectionSnapshot, MAX_PHOTOS_PER_FINDING, MAX_PHOTOS_PER_INSPECTION, photoPath } from "@/domain/operations";
import { buildReport } from "@/domain/report";
import { InspectionSchema } from "@/domain/schemas";
import type { Actor, Inspection, OperationResult } from "@/domain/types";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";
import { fitWithin } from "@/services/photos";

/** Photo evidence (D-058) through the real dispatch path. */

const T0 = "2026-11-28T12:00:00.000Z";
const run = (i: Inspection, op: OperationName, input: unknown, actor: Actor = "inspector") => applyOperation(i, P, { op, input, actor }, T0);
function ok<T = unknown>(r: OperationResult<unknown>): { inspection: Inspection; value: T; message: string } {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  return r as never;
}
const pid = (n: number) => `pho-${String(n).padStart(12, "0")}`;

function withFinding(): Inspection {
  let i = createInspection(P, { actor: "inspector", now: T0 });
  i = ok(run(i, "selectRoom", { roomId: "kitchen" })).inspection;
  return ok(run(i, "recordFinding", { description: "Water stain under the sink", severity: "minor", checklistItemId: "sink-faucet" })).inspection;
}
const fid = (i: Inspection) => i.findings[0]!.id;

describe("attachPhoto", () => {
  it("records a photo in this inspection's folder, captioned with the finding, audited, visible to Avery", () => {
    const i = withFinding();
    const r = ok<{ photo: { path: string; caption: string } }>(run(i, "attachPhoto", { findingId: fid(i), photoId: pid(1), width: 1600, height: 1200 }));
    expect(r.value.photo).toMatchObject({ path: photoPath(i.id, pid(1)), caption: "Water stain under the sink" });
    expect(r.inspection.auditLog.at(-1)).toMatchObject({ action: "photo_added", actor: "inspector", findingId: fid(i) });
    expect(getInspectionSnapshot(r.inspection, P).findings[0]).toMatchObject({ photos: [{ id: pid(1), caption: "Water stain under the sink" }] });
    expect(buildReport(r.inspection, P).rooms.find((x) => x.id === "kitchen")!.findings[0]!.photos).toHaveLength(1);
    expect(r.inspection.findings[0]!.updatedAt).toBeNull(); // evidence, not a correction
    expect(InspectionSchema.parse(r.inspection)).toEqual(r.inspection);
  });

  it("enforces limits, duplicates, removed findings and locks", () => {
    let i = withFinding();
    for (let n = 1; n <= MAX_PHOTOS_PER_FINDING; n += 1) i = ok(run(i, "attachPhoto", { findingId: fid(i), photoId: pid(n) })).inspection;
    expect(run(i, "attachPhoto", { findingId: fid(i), photoId: pid(9) })).toMatchObject({ ok: false, code: "LIMIT_REACHED" });

    const fresh = withFinding();
    const once = ok(run(fresh, "attachPhoto", { findingId: fid(fresh), photoId: pid(1) })).inspection;
    expect(run(once, "attachPhoto", { findingId: fid(fresh), photoId: pid(1) })).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    expect(run(fresh, "attachPhoto", { findingId: "fnd-0999", photoId: pid(1) })).toMatchObject({ ok: false, code: "UNKNOWN_FINDING" });
    expect(run(fresh, "attachPhoto", { findingId: fid(fresh), photoId: "../evil" })).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    expect(run(fresh, "attachPhoto", { findingId: fid(fresh), photoId: pid(1), path: "other/x.jpg" })).toMatchObject({ ok: false, code: "INVALID_INPUT" });

    const voided = ok(run(fresh, "voidFinding", { findingId: fid(fresh), reason: "recorded by mistake" })).inspection;
    expect(run(voided, "attachPhoto", { findingId: fid(fresh), photoId: pid(1) })).toMatchObject({ ok: false, code: "FINDING_VOIDED" });
    expect(run({ ...fresh, status: "approved" }, "attachPhoto", { findingId: fid(fresh), photoId: pid(1) })).toMatchObject({
      ok: false,
      code: "INSPECTION_LOCKED",
    });
  });

  it("caps photos per inspection", () => {
    let i = createInspection(P, { actor: "inspector", now: T0 });
    i = ok(run(i, "selectRoom", { roomId: "kitchen" })).inspection;
    let n = 0;
    for (let f = 0; f < 7; f += 1) {
      i = ok(run(i, "recordFinding", { description: `Scratch number ${f}`, severity: "cosmetic" })).inspection;
      const id = i.findings.at(-1)!.id;
      for (let k = 0; k < 3 && n < MAX_PHOTOS_PER_INSPECTION; k += 1) i = ok(run(i, "attachPhoto", { findingId: id, photoId: pid(++n) })).inspection;
    }
    expect(n).toBe(MAX_PHOTOS_PER_INSPECTION);
    expect(run(i, "attachPhoto", { findingId: i.findings.at(-1)!.id, photoId: pid(99) })).toMatchObject({ ok: false, code: "LIMIT_REACHED" });
  });
});

describe("captionPhoto and removePhoto", () => {
  it("Avery captions the most recent photo by default; repeating is a no-op; unknown photos are rejected", () => {
    let i = withFinding();
    i = ok(run(i, "attachPhoto", { findingId: fid(i), photoId: pid(1) })).inspection;
    i = ok(run(i, "attachPhoto", { findingId: fid(i), photoId: pid(2) })).inspection;
    const r = ok<{ photoId: string; changed: boolean }>(run(i, "captionPhoto", { findingId: fid(i), caption: "Close-up of the stain" }, "avery"));
    expect(r.value).toMatchObject({ photoId: pid(2), changed: true });
    expect(r.inspection.auditLog.at(-1)).toMatchObject({ action: "photo_captioned", actor: "avery" });
    expect(ok<{ changed: boolean }>(run(r.inspection, "captionPhoto", { findingId: fid(i), caption: "Close-up of the stain" }, "avery")).value.changed).toBe(false);
    expect(run(i, "captionPhoto", { findingId: fid(i), photoId: pid(7), caption: "Nope" })).toMatchObject({ ok: false, code: "UNKNOWN_PHOTO" });
    const bare = withFinding();
    expect(run(bare, "captionPhoto", { findingId: fid(bare), caption: "Nothing yet" }, "avery")).toMatchObject({ ok: false, code: "UNKNOWN_PHOTO" });
  });

  it("remove returns the storage path so the file can be deleted, and is audited", () => {
    let i = withFinding();
    i = ok(run(i, "attachPhoto", { findingId: fid(i), photoId: pid(1) })).inspection;
    const r = ok<{ path: string }>(run(i, "removePhoto", { findingId: fid(i), photoId: pid(1) }));
    expect(r.value.path).toBe(photoPath(i.id, pid(1)));
    expect(r.inspection.findings[0]!.photos).toEqual([]);
    expect(r.inspection.auditLog.at(-1)).toMatchObject({ action: "photo_removed" });
  });

  it("findings saved before photos existed still load", () => {
    const i = withFinding();
    const legacy = { ...i, findings: i.findings.map(({ photos, ...f }) => (void photos, f)) };
    expect(InspectionSchema.parse(legacy).findings[0]!.photos).toEqual([]);
  });
});

describe("fitWithin", () => {
  it("scales the longer edge down to 1600 and never up", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
