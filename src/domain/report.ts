import { getProgress } from "./operations";
import { SEVERITIES } from "./schemas";
import { withAdditions } from "./additions";
import type { AuditEvent, Finding, Inspection, Property, Severity } from "./types";
import type { z } from "zod";
import type { BaselineSchema } from "./schemas";

export type Baseline = z.infer<typeof BaselineSchema>;

/**
 * Inspection report, built ONLY from recorded data (D-033). Deterministic: the same
 * inspection always produces the same report. Nothing is inferred, scored or invented.
 */

export type ReportFinding = Pick<Finding, "id" | "description" | "severity" | "recordedBy"> & {
  roomName: string;
  itemLabel: string | null;
  edited: boolean;
  /** Photo evidence (D-058): references only; the files stay in private storage. */
  photos: { id: string; path: string; caption: string }[];
  /** With a move-in comparison (D-080): whether this issue is new since move-in or was already noted. */
  sinceMoveIn?: "new" | "noted" | null;
};

/** How one checklist item compares with the move-in (D-080). */
export type ComparisonChange = "new_issue" | "still_noted" | "improved" | "no_change" | "not_compared" | "not_in_move_in";
export const COMPARISON_LABEL: Record<ComparisonChange, string> = {
  new_issue: "New since move-in",
  still_noted: "Noted at move-in",
  improved: "Improved",
  no_change: "No change",
  not_compared: "Not compared",
  not_in_move_in: "Not in move-in",
};

export type ReportComparison = {
  moveIn: Pick<Baseline, "inspectionId" | "propertyName" | "inspectedOn" | "status" | "approvedBy" | "approvedAt" | "version">;
  counts: Record<ComparisonChange, number>;
  rooms: {
    id: string;
    name: string;
    items: {
      label: string;
      moveIn: { status: string; note: string | null; findings: { description: string; severity: Severity }[] } | null;
      moveOut: { status: string; note: string | null };
      change: ComparisonChange;
    }[];
  }[];
};

export type InspectionReport = {
  title: string;
  property: { name: string; addressLabel: string; isFictional: boolean };
  inspection: { id: string; type: string; status: Inspection["status"]; version: number };
  approval: Inspection["approval"];
  /**
   * Cover details and signers (D-079). `inspectedOn` falls back to the day the inspection started.
   * `kind` picks the signature layout: rentals (landlord + tenant) or a client inspection (inspector + client).
   */
  /** Move-in comparison for move-out and annual inspections with a linked move-in (D-080). */
  comparison: ReportComparison | null;
  details: {
    inspectedOn: string;
    inspectorName: string | null;
    inspectorLicense: string | null;
    kind: "rental" | "client";
    parties: { role: string; name: string | null }[];
  };
  isDraft: boolean;
  progress: { resolved: number; total: number };
  severityCounts: Record<Severity, number>;
  summary: string[];
  rooms: {
    id: string;
    name: string;
    complete: boolean;
    /** Added during this inspection (D-052). */
    added: boolean;
    /** note: the inspector's reason when an item was not inspected (D-072). */
    items: { label: string; status: string; note: string | null; findingIds: string[]; added: boolean }[];
    findings: ReportFinding[];
  }[];
  removedFindings: (ReportFinding & { reason: string; removedBy: string })[];
  audit: Pick<AuditEvent, "at" | "actor" | "action" | "summary">[];
  disclaimer: string;
};

const TYPE_LABEL: Record<Inspection["type"], string> = {
  move_in: "Move-in",
  move_out: "Move-out",
  annual: "Annual unit",
  home_inspection: "Home",
  custom: "Property",
};

export function buildReport(inspection: Inspection, baseProperty: Property): InspectionReport {
  const property = withAdditions(baseProperty, inspection);
  const progress = getProgress(inspection, property);
  const toReport = (f: Finding): ReportFinding => {
    const room = property.rooms.find((r) => r.id === f.roomId);
    return {
      id: f.id,
      description: f.description,
      severity: f.severity,
      recordedBy: f.recordedBy,
      roomName: room?.name ?? f.roomId,
      itemLabel: room?.checklist.find((c) => c.id === f.checklistItemId)?.label ?? null,
      edited: Boolean(f.updatedAt),
      photos: f.photos.map((p) => ({ id: p.id, path: p.path, caption: p.caption })),
    };
  };
  const active = inspection.findings.filter((f) => f.status === "active");
  const severityCounts = Object.fromEntries(SEVERITIES.map((s) => [s, active.filter((f) => f.severity === s).length])) as Record<
    Severity,
    number
  >;

  const comparison = buildComparison(inspection, property);
  const changeOf = (roomId: string, itemId: string | null): ComparisonChange | null =>
    comparison && itemId ? (comparisonIndex(comparison, property).get(`${roomId}\u0000${itemId}`) ?? null) : null;

  const rooms = property.rooms.map((room) => {
    const state = inspection.rooms.find((r) => r.roomId === room.id);
    const roomFindings = active.filter((f) => f.roomId === room.id);
    return {
      id: room.id,
      name: room.name,
      complete: progress.rooms.find((r) => r.roomId === room.id)!.complete,
      added: inspection.customRooms.some((r) => r.id === room.id),
      items: room.checklist.map((item) => ({
        label: item.label,
        added: inspection.customItems.some((c) => c.roomId === room.id && c.id === item.id),
        status: state?.checklist.find((c) => c.itemId === item.id)?.status ?? "pending",
        note: state?.checklist.find((c) => c.itemId === item.id)?.note ?? null,
        findingIds: roomFindings.filter((f) => f.checklistItemId === item.id).map((f) => f.id),
      })),
      findings: roomFindings.map((f) => {
        const r = toReport(f);
        if (!comparison) return r;
        const change = changeOf(f.roomId, f.checklistItemId);
        return { ...r, sinceMoveIn: change === "new_issue" ? "new" as const : change === "still_noted" ? "noted" as const : null };
      }).sort((a, b) => SEVERITIES.indexOf(b.severity) - SEVERITIES.indexOf(a.severity)),
    };
  });

  return {
    title: `${TYPE_LABEL[inspection.type]} inspection report: ${property.name}`,
    property: { name: property.name, addressLabel: property.addressLabel, isFictional: property.isFictional },
    inspection: { id: inspection.id, type: TYPE_LABEL[inspection.type], status: inspection.status, version: inspection.version },
    approval: inspection.approval,
    details: reportDetails(inspection),
    comparison,
    isDraft: inspection.status !== "approved",
    progress: { resolved: progress.resolved, total: progress.total },
    severityCounts,
    summary: buildSummary(inspection, property, active, severityCounts, progress, comparison),
    rooms,
    removedFindings: inspection.findings
      .filter((f) => f.status === "voided" && f.voided)
      .map((f) => ({ ...toReport(f), reason: f.voided!.reason, removedBy: f.voided!.by })),
    audit: inspection.auditLog.map(({ at, actor, action, summary }) => ({ at, actor, action, summary })),
    disclaimer:
      "All findings are observations reported by the human inspector and recorded with Inspectalk. They are not " +
      "independently verified and are not a safety, code-compliance or habitability certification. This report " +
      "does not assign liability or cost responsibility.",
  };
}

// ---------------------------------------------------------------------------
// Move-in comparison (D-080)

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

function compareStatus(moveIn: string | undefined, moveOut: string): ComparisonChange {
  if (moveIn === undefined) return "not_in_move_in";
  if (["pending", "not_inspected"].includes(moveIn) || ["pending", "not_inspected"].includes(moveOut)) return "not_compared";
  if (moveOut === "attention") return moveIn === "attention" ? "still_noted" : "new_issue";
  return moveIn === "attention" ? "improved" : "no_change";
}

function buildComparison(inspection: Inspection, property: Property): ReportComparison | null {
  const base = inspection.baseline;
  if (!base) return null;
  const byId = new Map(base.items.map((i) => [`${i.roomId}\u0000${i.itemId}`, i]));
  const byName = new Map(base.items.map((i) => [`${key(i.roomName)}\u0000${key(i.itemLabel)}`, i]));
  const counts = Object.fromEntries(Object.keys(COMPARISON_LABEL).map((k) => [k, 0])) as Record<ComparisonChange, number>;
  const rooms = property.rooms.map((room) => {
    const state = inspection.rooms.find((r) => r.roomId === room.id);
    return {
      id: room.id,
      name: room.name,
      items: room.checklist.map((item) => {
        const out = state?.checklist.find((c) => c.itemId === item.id);
        const moveIn = byId.get(`${room.id}\u0000${item.id}`) ?? byName.get(`${key(room.name)}\u0000${key(item.label)}`);
        const change = compareStatus(moveIn?.status, out?.status ?? "pending");
        counts[change] += 1;
        return {
          label: item.label,
          moveIn: moveIn
            ? { status: moveIn.status, note: moveIn.note, findings: moveIn.findings.map(({ description, severity }) => ({ description, severity })) }
            : null,
          moveOut: { status: out?.status ?? "pending", note: out?.note ?? null },
          change,
        };
      }),
    };
  });
  const { inspectionId, propertyName, inspectedOn, status, approvedBy, approvedAt, version } = base;
  return { moveIn: { inspectionId, propertyName, inspectedOn, status, approvedBy, approvedAt, version }, counts, rooms };
}

function comparisonIndex(comparison: ReportComparison, property: Property): Map<string, ComparisonChange> {
  const map = new Map<string, ComparisonChange>();
  for (const room of comparison.rooms) {
    const def = property.rooms.find((r) => r.id === room.id);
    room.items.forEach((item, i) => {
      const itemId = def?.checklist[i]?.id;
      if (itemId) map.set(`${room.id}\u0000${itemId}`, item.change);
    });
  }
  return map;
}

/**
 * Frozen copy of a move-in inspection's results for comparison (D-080). Built on the server from the member's
 * own inspection when they link it, so later edits to the move-in don't change an existing move-out report.
 */
export function baselineSnapshot(moveIn: Inspection, baseProperty: Property, linkedAt: string): Baseline {
  const property = withAdditions(baseProperty, moveIn);
  const active = moveIn.findings.filter((f) => f.status === "active");
  return {
    inspectionId: moveIn.id,
    propertyName: property.name.slice(0, 80),
    inspectedOn: reportDetails(moveIn).inspectedOn,
    status: moveIn.status,
    approvedBy: moveIn.approval?.approvedBy ?? null,
    approvedAt: moveIn.approval?.approvedAt ?? null,
    version: moveIn.version,
    linkedAt,
    items: property.rooms.flatMap((room) => {
      const state = moveIn.rooms.find((r) => r.roomId === room.id);
      return room.checklist.map((item) => {
        const c = state?.checklist.find((x) => x.itemId === item.id);
        return {
          roomId: room.id,
          itemId: item.id,
          roomName: room.name.slice(0, 80),
          itemLabel: item.label.slice(0, 80),
          status: c?.status ?? "pending",
          note: c?.note ?? null,
          findings: active
            .filter((f) => f.roomId === room.id && f.checklistItemId === item.id)
            .slice(0, 40)
            .map((f) => ({ id: f.id, description: f.description.slice(0, 500), severity: f.severity })),
        };
      });
    }).slice(0, 400),
  };
}

const RENTAL_TYPES = new Set<Inspection["type"]>(["move_in", "move_out", "annual"]);

function reportDetails(inspection: Inspection): InspectionReport["details"] {
  const d = inspection.details;
  const started = inspection.auditLog[0]?.at ?? new Date().toISOString();
  const rental = RENTAL_TYPES.has(inspection.type);
  return {
    inspectedOn: d.inspectedOn ?? started.slice(0, 10),
    inspectorName: d.inspectorName,
    inspectorLicense: d.inspectorLicense,
    kind: rental ? "rental" : "client",
    parties: rental
      ? [
          { role: "Landlord / manager", name: d.landlordName },
          { role: "Tenant(s)", name: d.tenantNames },
        ]
      : [{ role: "Client", name: d.clientName }],
  };
}

/** "2026-12-11" → "December 11, 2026" (no time zone shift). */
export function formatInspectionDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1)).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

function buildSummary(
  inspection: Inspection,
  property: Property,
  active: Finding[],
  counts: Record<Severity, number>,
  progress: ReturnType<typeof getProgress>,
  comparison: ReportComparison | null = null,
): string[] {
  const lines: string[] = [];
  const statusText = {
    not_started: "has not been started",
    in_progress: "is in progress",
    ready_for_review: "is ready for human review",
    approved: "has been approved",
  }[inspection.status];
  lines.push(`This ${TYPE_LABEL[inspection.type].toLowerCase()} inspection of ${property.name} ${statusText}.`);
  lines.push(`${progress.resolved} of ${progress.total} checklist items are resolved.`);

  if (active.length === 0) {
    lines.push("No findings were reported.");
  } else {
    const parts = SEVERITIES.slice()
      .reverse()
      .filter((s) => counts[s] > 0)
      .map((s) => `${counts[s]} ${s}`);
    lines.push(`The inspector reported ${active.length} finding${active.length === 1 ? "" : "s"}: ${parts.join(", ")}.`);
    const byRoom = property.rooms
      .map((r) => ({ name: r.name, n: active.filter((f) => f.roomId === r.id).length }))
      .filter((r) => r.n > 0)
      .map((r) => `${r.name} (${r.n})`);
    lines.push(`Findings by room: ${byRoom.join(", ")}.`);
    const major = active.filter((f) => f.severity === "major");
    if (major.length) {
      lines.push(`Major findings: ${major.map((f) => `${f.description} (${property.rooms.find((r) => r.id === f.roomId)?.name})`).join("; ")}.`);
    }
  }
  const removed = inspection.findings.filter((f) => f.status === "voided").length;
  if (removed) {
    lines.push(
      removed === 1
        ? "1 finding was removed by the inspector and is listed separately."
        : `${removed} findings were removed by the inspector and are listed separately.`,
    );
  }
  if (progress.pendingItems.length) {
    const shown = progress.pendingItems.slice(0, 5).map((p) => `${p.roomName}: ${p.label}`).join("; ");
    const more = progress.pendingItems.length - 5;
    lines.push(`Still pending: ${shown}${more > 0 ? `, and ${more} more` : ""}.`);
  }
  if (comparison) {
    const c = comparison.counts;
    const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
    lines.push(
      `Compared with the move-in inspection of ${formatInspectionDate(comparison.moveIn.inspectedOn)}` +
        `${comparison.moveIn.approvedBy ? ` (approved by ${comparison.moveIn.approvedBy})` : " (not approved)"}: ` +
        `${n(c.new_issue, "new issue", "new issues")}, ${n(c.still_noted, "item already noted at move-in", "items already noted at move-in")}, ` +
        `${n(c.improved, "item improved", "items improved")}.`,
    );
  }
  if (inspection.approval) lines.push(`Approved by ${inspection.approval.approvedBy}.`);
  return lines;
}
