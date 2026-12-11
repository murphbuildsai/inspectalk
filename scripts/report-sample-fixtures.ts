import { createInspection } from "../src/domain/operations";
import { baselineSnapshot } from "../src/domain/report";
import { InspectionSchema, PropertySchema } from "../src/domain/schemas";
import { findBuiltInTemplate } from "../src/domain/templates";
import type { AuditEvent, Finding, Inspection, Property, Severity } from "../src/domain/types";
import { WESTBROOK_RESIDENCE } from "../src/domain/westbrook";

export const SAMPLE_DATE = "2026-12-11T15:00:00.000Z";
const ctx = { actor: "inspector" as const, now: SAMPLE_DATE };
const at = (minute: number) => new Date(Date.parse(SAMPLE_DATE) + minute * 60_000).toISOString();

type FindingInput = [roomId: string, itemId: string, description: string, severity: Severity];

/** Offline fictional snapshots, using the createInspection fixture base from the unit tests. */
function findings(inputs: FindingInput[]): Finding[] {
  return inputs.map(([roomId, checklistItemId, description, severity], index) => ({
    id: `fnd-${String(index + 1).padStart(4, "0")}`, roomId, checklistItemId, description, severity,
    basis: "reported_by_inspector", recordedBy: index % 2 ? "avery" : "inspector", recordedAt: at(index + 1),
    status: "active", updatedAt: null, voided: null,
    photos: index < 2 ? [{
      id: `pho-${String(index + 1).padStart(8, "0")}`, path: `sample/pho-${index + 1}.jpg`,
      caption: `Fictional sample: ${description}`, width: 1200, height: 800, addedBy: "inspector", addedAt: at(16 + index),
    }] : [],
  }));
}

function resolveItems(inspection: Inspection): void {
  for (const room of inspection.rooms) {
    for (const item of room.checklist) {
      item.status = inspection.findings.some((f) => f.status === "active" && f.roomId === room.roomId && f.checklistItemId === item.itemId)
        ? "attention" : "satisfactory";
    }
  }
}

function auditEvent(index: number, action: AuditEvent["action"], summary: string, roomId: string | null = null, findingId: string | null = null): AuditEvent {
  return { id: `evt-${String(index).padStart(4, "0")}`, at: at(index), actor: index % 2 ? "avery" : "inspector", action, summary, roomId, findingId };
}

/** Fictional approved move-in for the comparison sample (D-080): two issues already noted when the tenants moved in. */
export function sampleMoveIn(): Inspection {
  const property = WESTBROOK_RESIDENCE;
  const moveIn = createInspection(property, { actor: "inspector", now: "2025-12-01T15:00:00.000Z" }, {
    type: "move_in",
    details: { inspectedOn: "2025-12-01", inspectorName: "Billy Murphy", tenantNames: "Jordan Lee, Sam Rivera", landlordName: "Westbrook Property Co." },
  });
  moveIn.id = "insp-sample-move-in";
  moveIn.findings = findings([
    ["living-room", "walls", "Light scuffs on the wall beside the entry", "cosmetic"],
    ["bathroom", "vanity-sink", "Small chip on the vanity edge", "cosmetic"],
    ["kitchen", "countertops", "Faint knife marks on the counter by the stove", "cosmetic"],
  ]).map((f) => ({ ...f, photos: [] }));
  resolveItems(moveIn);
  moveIn.status = "approved";
  moveIn.approval = { approvedBy: "Billy Murphy", approvedAt: "2025-12-01T17:00:00.000Z" };
  moveIn.version = 18;
  return InspectionSchema.parse(moveIn);
}

export function sampleMoveout(): { inspection: Inspection; property: Property } {
  const property = WESTBROOK_RESIDENCE;
  const inspection = createInspection(property, ctx, {
    details: { inspectedOn: "2026-12-11", inspectorName: "Billy Murphy", tenantNames: "Jordan Lee, Sam Rivera", landlordName: "Westbrook Property Co." },
  });
  inspection.customRooms = [{ id: "laundry-room", name: "Laundry room", addedBy: "inspector", addedAt: at(1) }];
  inspection.customItems = [
    { roomId: "laundry-room", id: "washer", label: "Washer connections", addedBy: "inspector", addedAt: at(1) },
    { roomId: "laundry-room", id: "dryer", label: "Dryer vent", addedBy: "inspector", addedAt: at(1) },
  ];
  inspection.rooms.push({ roomId: "laundry-room", checklist: [
    { itemId: "washer", status: "pending", note: null }, { itemId: "dryer", status: "pending", note: null },
  ] });
  inspection.findings = findings([
    ["living-room", "walls", "Small scuff on the wall beside the entry", "cosmetic"],
    ["living-room", "outlets-lighting", "Outlet cover is loose beside the sofa", "minor"],
    ["kitchen", "sink-faucet", "Faucet drips when the handle is closed", "moderate"],
    ["kitchen", "cabinets", "Upper cabinet hinge is loose", "minor"],
    ["bedroom", "flooring", "Carpet edge is lifted at the doorway", "moderate"],
    ["bathroom", "ventilation", "Ventilation fan does not run", "major"],
    ["bathroom", "vanity-sink", "Small chip on the vanity edge", "cosmetic"],
    ["laundry-room", "washer", "Water staining at the washer connection", "moderate"],
    ["bedroom", "walls", "Mark initially recorded as wall damage", "minor"],
  ]);
  inspection.findings[3]!.updatedAt = at(13);
  inspection.findings[8]!.status = "voided";
  inspection.findings[8]!.voided = { reason: "Removable tape residue; no wall damage", by: "avery", at: at(14) };
  resolveItems(inspection);
  const skipped = inspection.rooms.find((r) => r.roomId === "kitchen")!.checklist.find((i) => i.itemId === "appliances")!;
  skipped.status = "not_inspected";
  skipped.note = "Refrigerator was disconnected; operation could not be checked";
  inspection.status = "ready_for_review";
  inspection.activeRoomId = "laundry-room";
  inspection.version = 24;
  inspection.sequence = 24;
  // Exactly 25 complete fictional log entries, including every sample finding and its revision.
  inspection.auditLog = [
    auditEvent(0, "inspection_started", "Move-out inspection opened for Westbrook Residence"),
    auditEvent(1, "room_added", "Laundry room added with washer connections and dryer vent", "laundry-room"),
    ...inspection.findings.map((f, index) => auditEvent(index + 2, "finding_recorded", `${f.id}: ${f.description} (${f.severity})`, f.roomId, f.id)),
    auditEvent(11, "room_selected", "Kitchen selected for the appliance check", "kitchen"),
    auditEvent(12, "checklist_status_set", `Appliances: not_inspected - ${skipped.note}`, "kitchen"),
    auditEvent(13, "finding_updated", "fnd-0004 corrected: upper cabinet hinge, not lower cabinet", "kitchen", "fnd-0004"),
    auditEvent(14, "finding_voided", "fnd-0009 removed at inspector request: removable tape residue", "bedroom", "fnd-0009"),
    auditEvent(15, "room_selected", "Living room selected to attach evidence", "living-room"),
    auditEvent(16, "photo_added", "Sample photo attached to fnd-0001", "living-room", "fnd-0001"),
    auditEvent(17, "photo_added", "Sample photo attached to fnd-0002", "living-room", "fnd-0002"),
    ...["Living room", "Kitchen", "Bedroom", "Bathroom", "Laundry room"].map((name, index) =>
      auditEvent(index + 18, "checklist_status_set", `${name}: remaining checklist items confirmed satisfactory`)),
    auditEvent(23, "room_selected", "Laundry room selected for final review", "laundry-room"),
    auditEvent(24, "status_changed", "Inspection status: in_progress → ready_for_review"),
  ];
  inspection.baseline = baselineSnapshot(sampleMoveIn(), property, at(2));
  return { inspection: InspectionSchema.parse(inspection), property: PropertySchema.parse(property) };
}

export function sampleHomeApproved(): { inspection: Inspection; property: Property } {
  const template = findBuiltInTemplate("builtin-home")!;
  const property = PropertySchema.parse({
    id: "prop-fictional-maple", name: "Maple House (fictional)", addressLabel: "24 Example Lane, Sampletown - fictional review property",
    isFictional: true, rooms: template.rooms,
  });
  const inspection = createInspection(property, ctx, {
    type: template.type, templateId: template.id, embedProperty: true,
    details: { inspectedOn: "2026-12-10", inspectorName: "Billy Murphy", inspectorLicense: "HI-00000 (sample)", clientName: "Taylor Morgan" },
  });
  inspection.findings = findings([
    ["exterior-grounds", "grading-drainage", "Low area beside the rear wall collects water", "moderate"],
    ["exterior-grounds", "siding-trim", "Paint is flaking on the porch trim", "cosmetic"],
    ["roof", "roof-covering", "Several shingles are lifted near the rear edge", "major"],
    ["roof", "gutters-downspouts", "Downspout discharges beside the foundation", "moderate"],
    ["structure-foundation", "foundation-walls", "Narrow vertical crack on the east foundation wall", "minor"],
    ["attic-insulation", "attic-access", "Attic hatch weatherstrip is missing", "minor"],
    ["electrical", "outlets-gfci", "Kitchen GFCI did not respond to the test button", "major"],
    ["plumbing", "fixtures-leaks", "Drip observed at the utility sink trap", "moderate"],
    ["heating-cooling", "filters", "Air filter is visibly loaded with dust", "minor"],
    ["kitchen", "cabinets-counters", "Small chip on the countertop corner", "cosmetic"],
    ["bathrooms", "ventilation", "Upstairs exhaust fan is noisy", "minor"],
    ["interior", "stairs-railings", "Handrail is loose at the lower fixing", "major"],
    ["interior", "windows", "Front window latch does not engage", "moderate"],
    ["garage", "fire-separation-door", "Door does not close fully from halfway open", "moderate"],
    ["garage", "floor-walls", "Small surface chip at the garage threshold", "cosmetic"],
  ]);
  resolveItems(inspection);
  for (const [roomId, itemId, note] of [
    ["attic-insulation", "insulation", "Attic viewed from the hatch only; stored boxes blocked access"],
    ["heating-cooling", "cooling-system", "Cooling system not operated because of low outdoor temperature"],
  ]) {
    const item = inspection.rooms.find((r) => r.roomId === roomId)!.checklist.find((i) => i.itemId === itemId)!;
    item.status = "not_inspected";
    item.note = note!;
  }
  inspection.status = "approved";
  inspection.approval = { approvedBy: "Billy Murphy", approvedAt: at(40) };
  inspection.activeRoomId = "garage";
  inspection.auditLog = [
    auditEvent(0, "inspection_started", "Full home inspection opened for fictional Maple House"),
    ...inspection.findings.map((f, index) => auditEvent(index + 1, "finding_recorded", `${f.id}: ${f.description} (${f.severity})`, f.roomId, f.id)),
    auditEvent(16, "photo_added", "Sample photo attached to fnd-0001", "exterior-grounds", "fnd-0001"),
    auditEvent(17, "photo_added", "Sample photo attached to fnd-0002", "exterior-grounds", "fnd-0002"),
    ...property.rooms.map((r, index) => auditEvent(index + 18, "checklist_status_set", `${r.name}: checklist resolved; access limitations recorded where applicable`, r.id)),
    auditEvent(30, "checklist_status_set", "Insulation not inspected: access blocked by stored boxes", "attic-insulation"),
    auditEvent(32, "checklist_status_set", "Cooling system not inspected: low outdoor temperature", "heating-cooling"),
    auditEvent(38, "status_changed", "Inspection status: in_progress → ready_for_review"),
    { ...auditEvent(40, "report_approved", "Report approved by Billy Murphy"), actor: "inspector" },
  ];
  inspection.version = 40;
  inspection.sequence = 40;
  return { inspection: InspectionSchema.parse(inspection), property };
}
