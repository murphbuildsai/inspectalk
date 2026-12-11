import type { z } from "zod";
import { isAddedRoom, sameLabel, slugify, tidyLabel, uniqueId, withAdditions } from "./additions";
import {
  AddChecklistItemInputSchema,
  AddRoomInputSchema,
  AttachPhotoInputSchema,
  CaptionPhotoInputSchema,
  RemovePhotoInputSchema,
  RecordFindingInputSchema,
  SEVERITIES,
  SelectRoomInputSchema,
  ApproveInspectionInputSchema,
  EMPTY_REPORT_DETAILS,
  SetBaselineInputSchema,
  SetReportDetailsInputSchema,
  SetChecklistStatusInputSchema,
  SetInspectionStatusInputSchema,
  UpdateFindingInputSchema,
  VoidFindingInputSchema,
} from "./schemas";
import type {
  AuditEvent,
  ChecklistItemStatus,
  Finding,
  Inspection,
  OperationContext,
  OperationFailure,
  OperationResult,
  Property,
  Room,
  RoomId,
} from "./types";

/**
 * Deterministic inspection operations.
 *
 * These pure functions are THE inspection engine. Manual UI controls and
 * Avery's Edge MCP tools both call them (through the store), so there is exactly
 * one code path for every mutation. They never read the clock or random state:
 * time and actor are injected through OperationContext.
 */

/** Identical findings recorded within this window are treated as a repeated call. */
export const DUPLICATE_WINDOW_MS = 60_000;

const TYPE_LABEL: Record<Inspection["type"], string> = {
  move_out: "Move-out inspection",
  move_in: "Move-in inspection",
  annual: "Annual unit inspection",
  home_inspection: "Home inspection",
  custom: "Inspection",
};

/**
 * A fresh inspection. Without options it is the Westbrook demo (the property is not stored on it);
 * from a template (D-072) the property and rooms are copied onto the inspection.
 */
export function createInspection(
  property: Property,
  ctx: OperationContext,
  options: { type?: Inspection["type"]; templateId?: string | null; embedProperty?: boolean; details?: Partial<Inspection["details"]> } = {},
): Inspection {
  const type = options.type ?? "move_out";
  return {
    id: `insp-${property.id}-001`,
    propertyId: property.id,
    type,
    ...(options.embedProperty ? { property } : {}),
    templateId: options.templateId ?? null,
    details: { ...EMPTY_REPORT_DETAILS, ...options.details },
    baseline: null,
    status: "not_started",
    activeRoomId: null,
    approval: null,
    rooms: property.rooms.map((room) => ({
      roomId: room.id,
      checklist: room.checklist.map((item) => ({ itemId: item.id, status: "pending" as const, note: null })),
    })),
    findings: [],
    customRooms: [],
    customItems: [],
    auditLog: [
      {
        id: "evt-0000",
        at: ctx.now,
        actor: ctx.actor,
        action: "inspection_started",
        summary: `${TYPE_LABEL[type]} opened for ${property.name}`,
        roomId: null,
        findingId: null,
      },
    ],
    sequence: 0,
    version: 0,
  };
}

export function findRoom(property: Property, roomId: RoomId): Room | undefined {
  return property.rooms.find((room) => room.id === roomId);
}

// ---------------------------------------------------------------------------

export function selectRoom(
  inspection: Inspection,
  property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ room: Room; changed: boolean }> {
  const parsed = SelectRoomInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);

  const locked = lockedFailure(inspection);
  if (locked) return locked;

  const room = findRoom(property, parsed.data.roomId);
  if (!room) return fail("UNKNOWN_ROOM", `Unknown room. Valid rooms: ${property.rooms.map((r) => r.id).join(", ")}.`);

  if (inspection.activeRoomId === room.id) {
    return {
      ok: true,
      inspection,
      value: { room, changed: false },
      message: `${room.name} is already the active room.`,
    };
  }

  const next = bump(inspection);
  next.activeRoomId = room.id;
  next.status = inspection.status === "not_started" ? "in_progress" : inspection.status;
  next.auditLog = [
    ...inspection.auditLog,
    audit(next, ctx, "room_selected", `Active room set to ${room.name}`, room.id, null),
  ];

  return { ok: true, inspection: next, value: { room, changed: true }, message: `${room.name} selected.` };
}

// ---------------------------------------------------------------------------

export function recordFinding(
  inspection: Inspection,
  property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ finding: Finding; duplicate: boolean }> {
  const parsed = RecordFindingInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);

  const locked = lockedFailure(inspection);
  if (locked) return locked;

  const input = parsed.data;
  // Invariant: findings are recorded ONLY in the active room (the room shown on screen), so a
  // finding can never silently land in a room the inspector isn't looking at (live run 4).
  const activeRoomId = inspection.activeRoomId;
  if (!activeRoomId) {
    return fail("NO_ACTIVE_ROOM", "No room is active. Select the room first (inspection_select_room).");
  }

  const room = findRoom(property, activeRoomId);
  if (!room) return fail("UNKNOWN_ROOM", `Unknown room. Valid rooms: ${property.rooms.map((r) => r.id).join(", ")}.`);

  if (input.roomId && input.roomId !== activeRoomId) {
    const requested = findRoom(property, input.roomId);
    if (!requested) return unknownRoom(property, input.roomId, "Nothing was recorded.");
    return fail(
      "ROOM_NOT_ACTIVE",
      `The active room is ${room.name}, but the finding was for ${requested?.name ?? input.roomId}. ` +
        `If the inspector means ${requested?.name ?? input.roomId}, select it first with inspection_select_room; ` +
        `otherwise ask which room they mean. Nothing was recorded.`,
    );
  }

  const checklistItemId = input.checklistItemId ?? null;
  if (checklistItemId && !room.checklist.some((item) => item.id === checklistItemId)) {
    return fail(
      "UNKNOWN_CHECKLIST_ITEM",
      `Checklist item '${checklistItemId}' does not exist in ${room.name}. Valid items: ${room.checklist
        .map((item) => item.id)
        .join(", ")}. Omit checklistItemId if none fits.`,
    );
  }

  const description = normalizeWhitespace(input.description);

  // Duplicate-mutation guard: a repeated tool execution (or double click) with the
  // same content inside the window returns the existing finding unchanged.
  const duplicate = inspection.findings.find(
    (f) =>
      f.status === "active" &&
      f.roomId === room.id &&
      f.checklistItemId === checklistItemId &&
      f.severity === input.severity &&
      normalizeForComparison(f.description) === normalizeForComparison(description) &&
      Date.parse(ctx.now) - Date.parse(f.recordedAt) <= DUPLICATE_WINDOW_MS,
  );
  if (duplicate) {
    return {
      ok: true,
      inspection,
      value: { finding: duplicate, duplicate: true },
      message: `This finding was already recorded (${duplicate.id}); no duplicate was created.`,
    };
  }

  const next = bump(inspection);
  const finding: Finding = {
    id: `fnd-${String(next.sequence).padStart(4, "0")}`,
    roomId: room.id,
    checklistItemId,
    description,
    severity: input.severity,
    basis: "reported_by_inspector",
    recordedBy: ctx.actor,
    recordedAt: ctx.now,
    status: "active",
    updatedAt: null,
    voided: null,
    photos: [],
  };

  next.findings = [...inspection.findings, finding];
  next.status = inspection.status === "not_started" ? "in_progress" : inspection.status;
  if (checklistItemId) {
    next.rooms = inspection.rooms.map((rs) =>
      rs.roomId !== room.id
        ? rs
        : {
            ...rs,
            checklist: rs.checklist.map((item) =>
              item.itemId === checklistItemId ? { ...item, status: "attention" as const } : item,
            ),
          },
    );
  }
  next.auditLog = [
    ...inspection.auditLog,
    audit(
      next,
      ctx,
      "finding_recorded",
      `${capitalize(finding.severity)} finding in ${room.name}: ${finding.description}`,
      room.id,
      finding.id,
    ),
  ];

  return {
    ok: true,
    inspection: next,
    value: { finding, duplicate: false },
    message: `Recorded ${finding.severity} finding ${finding.id} in ${room.name}.`,
  };
}

// ---------------------------------------------------------------------------

export function setChecklistStatus(
  inspection: Inspection,
  property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ roomId: RoomId; checklistItemId: string; status: ChecklistItemStatus; changed: boolean }> {
  const parsed = SetChecklistStatusInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);
  const locked = lockedFailure(inspection);
  if (locked) return locked;

  const input = parsed.data;
  const room = activeRoomOrFailure(inspection, property, input.roomId, "checklist update");
  if ("ok" in room) return room;

  const item = room.checklist.find((c) => c.id === input.checklistItemId);
  if (!item) {
    return fail(
      "UNKNOWN_CHECKLIST_ITEM",
      `Checklist item '${input.checklistItemId}' does not exist in ${room.name}. Valid items: ${room.checklist.map((c) => c.id).join(", ")}.`,
    );
  }

  // D-028: an item with open findings needs attention; it can't be marked fine or unchecked.
  const open = activeFindingsFor(inspection, room.id, item.id);
  if (open.length > 0 && input.status !== "attention") {
    return fail(
      "ITEM_HAS_FINDINGS",
      `${item.label} in ${room.name} has ${open.length} open finding(s) (${open.map((f) => f.id).join(", ")}). ` +
        `It stays 'attention' until those findings are voided or corrected. Nothing was changed.`,
    );
  }

  // D-072: "not inspected" needs the inspector's reason; it is stored with the item.
  const note = input.status === "not_inspected" ? (input.note ?? null) : null;
  if (input.status === "not_inspected" && !note) {
    return fail(
      "INVALID_INPUT",
      `Marking ${item.label} as not inspected needs the inspector's reason (e.g. "viewed from the hatch only"). Ask for it, then call again with note. Nothing was changed.`,
    );
  }

  const current = itemStatus(inspection, room.id, item.id);
  const currentNote = itemNote(inspection, room.id, item.id);
  if (current === input.status && currentNote === note) {
    return {
      ok: true,
      inspection,
      value: { roomId: room.id, checklistItemId: item.id, status: current, changed: false },
      message: `${item.label} in ${room.name} is already ${current}.`,
    };
  }

  const next = bump(inspection);
  next.status = inspection.status === "not_started" ? "in_progress" : inspection.status;
  next.rooms = withItemStatus(inspection.rooms, room.id, item.id, input.status, note);
  next.auditLog = [
    ...inspection.auditLog,
    audit(next, ctx, "checklist_status_set", `${room.name}, ${item.label}: ${current} → ${input.status}`, room.id, null, {
      checklistItemId: item.id,
      from: current,
      to: input.status,
      ...(note ? { note } : {}),
    }),
  ];
  return {
    ok: true,
    inspection: next,
    value: { roomId: room.id, checklistItemId: item.id, status: input.status, changed: true },
    message: note
      ? `${item.label} in ${room.name} marked not inspected: ${note}.`
      : `${item.label} in ${room.name} marked ${input.status}.`,
  };
}

export function updateFinding(
  inspection: Inspection,
  property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ finding: Finding; changed: boolean }> {
  const parsed = UpdateFindingInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);
  const locked = lockedFailure(inspection);
  if (locked) return locked;

  const input = parsed.data;
  const finding = inspection.findings.find((f) => f.id === input.findingId);
  if (!finding) return fail("UNKNOWN_FINDING", `No finding '${input.findingId}'. Use inspection_get_state for ids.`);
  if (finding.status === "voided") return fail("FINDING_VOIDED", `${finding.id} was removed and can't be edited.`);
  const room = findRoom(property, finding.roomId)!;

  if (input.checklistItemId && !room.checklist.some((c) => c.id === input.checklistItemId)) {
    return fail(
      "UNKNOWN_CHECKLIST_ITEM",
      `Checklist item '${input.checklistItemId}' does not exist in ${room.name} (the finding's room). Valid items: ${room.checklist.map((c) => c.id).join(", ")}.`,
    );
  }

  const updated: Finding = {
    ...finding,
    description: input.description !== undefined ? normalizeWhitespace(input.description) : finding.description,
    severity: input.severity ?? finding.severity,
    checklistItemId: input.checklistItemId !== undefined ? input.checklistItemId : finding.checklistItemId,
  };
  const before = { description: finding.description, severity: finding.severity, checklistItemId: finding.checklistItemId };
  const after = { description: updated.description, severity: updated.severity, checklistItemId: updated.checklistItemId };
  if (JSON.stringify(before) === JSON.stringify(after)) {
    return { ok: true, inspection, value: { finding, changed: false }, message: `${finding.id} already has those values.` };
  }

  const next = bump(inspection);
  updated.updatedAt = ctx.now;
  next.findings = inspection.findings.map((f) => (f.id === finding.id ? updated : f));
  next.rooms = recomputeItems(next, room.id, [finding.checklistItemId, updated.checklistItemId]);
  next.auditLog = [
    ...inspection.auditLog,
    audit(next, ctx, "finding_updated", `Updated ${finding.id} in ${room.name}`, room.id, finding.id, { before, after }),
  ];
  return { ok: true, inspection: next, value: { finding: updated, changed: true }, message: `Updated ${finding.id} in ${room.name}.` };
}

export function voidFinding(
  inspection: Inspection,
  property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ finding: Finding; changed: boolean }> {
  const parsed = VoidFindingInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);
  const locked = lockedFailure(inspection);
  if (locked) return locked;

  const input = parsed.data;
  const finding = inspection.findings.find((f) => f.id === input.findingId);
  if (!finding) return fail("UNKNOWN_FINDING", `No finding '${input.findingId}'. Use inspection_get_state for ids.`);
  if (finding.status === "voided") {
    return { ok: true, inspection, value: { finding, changed: false }, message: `${finding.id} was already removed.` };
  }
  const room = findRoom(property, finding.roomId)!;

  const next = bump(inspection);
  const voided: Finding = {
    ...finding,
    status: "voided",
    updatedAt: ctx.now,
    voided: { reason: normalizeWhitespace(input.reason), at: ctx.now, by: ctx.actor },
  };
  next.findings = inspection.findings.map((f) => (f.id === finding.id ? voided : f));
  next.rooms = recomputeItems(next, room.id, [finding.checklistItemId]);
  next.auditLog = [
    ...inspection.auditLog,
    audit(next, ctx, "finding_voided", `Removed ${finding.id} in ${room.name}: ${voided.voided!.reason}`, room.id, finding.id, {
      reason: voided.voided!.reason,
    }),
  ];
  const itemNote =
    finding.checklistItemId && itemStatus(next, room.id, finding.checklistItemId) === "pending"
      ? ` Its checklist item is back to pending.`
      : "";
  return { ok: true, inspection: next, value: { finding: voided, changed: true }, message: `Removed ${finding.id} from ${room.name}.${itemNote}` };
}

export function setInspectionStatus(
  inspection: Inspection,
  property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ status: Inspection["status"]; changed: boolean }> {
  const parsed = SetInspectionStatusInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);
  const target = parsed.data.status;

  if (inspection.status === "approved") return fail("INSPECTION_LOCKED", "The inspection is approved and can no longer change.");
  if (inspection.status === target) {
    return { ok: true, inspection, value: { status: target, changed: false }, message: `The inspection is already ${target.replaceAll("_", " ")}.` };
  }

  if (target === "ready_for_review") {
    const progress = getProgress(inspection, property);
    if (progress.pendingItems.length > 0) {
      const sample = progress.pendingItems.slice(0, 6).map((p) => `${p.roomName}: ${p.label}`).join("; ");
      return fail(
        "NOT_READY",
        `${progress.pendingItems.length} checklist item(s) are still pending (${sample}${progress.pendingItems.length > 6 ? "; …" : ""}). ` +
          `Every item must be satisfactory or attention before review. Nothing was changed.`,
      );
    }
  } else {
    // Reopening a locked inspection is a human decision.
    if (inspection.status !== "ready_for_review" || ctx.actor !== "inspector") {
      return fail("TRANSITION_NOT_ALLOWED", "Only the inspector can reopen an inspection that is ready for review.");
    }
  }

  const next = bump(inspection);
  next.status = target;
  next.auditLog = [
    ...inspection.auditLog,
    audit(next, ctx, "status_changed", `Inspection ${inspection.status.replaceAll("_", " ")} → ${target.replaceAll("_", " ")}`, null, null, {
      from: inspection.status,
      to: target,
    }),
  ];
  return {
    ok: true,
    inspection: next,
    value: { status: target, changed: true },
    message: target === "ready_for_review" ? "Inspection marked ready for review and locked for editing." : "Inspection reopened.",
  };
}

/**
 * Final human approval of the report. Inspector only (Avery has no tool for it), only from
 * ready_for_review, permanent: an approved inspection can never change again.
 */
export function approveInspection(
  inspection: Inspection,
  _property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ approvedBy: string; approvedAt: string }> {
  const parsed = ApproveInspectionInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);
  if (ctx.actor !== "inspector") return fail("TRANSITION_NOT_ALLOWED", "Only a human can approve an inspection report.");
  if (inspection.status === "approved") return fail("INSPECTION_LOCKED", "This inspection is already approved.");
  if (inspection.status !== "ready_for_review") {
    return fail("NOT_READY", "Mark the inspection ready for review before approving the report.");
  }

  const approvedBy = normalizeWhitespace(parsed.data.approverName);
  const next = bump(inspection);
  next.status = "approved";
  next.approval = { approvedBy, approvedAt: ctx.now };
  next.auditLog = [
    ...inspection.auditLog,
    audit(next, ctx, "report_approved", `Report approved by ${approvedBy}`, null, null, { approvedBy }),
  ];
  return {
    ok: true,
    inspection: next,
    value: { approvedBy, approvedAt: ctx.now },
    message: `Report approved by ${approvedBy}. The inspection is now permanently locked.`,
  };
}

// ---------------------------------------------------------------------------
// Photo evidence (D-058). The browser uploads the file first, then records it here; the engine only keeps
// the reference, so the record stays the single source of truth.

export const MAX_PHOTOS_PER_FINDING = 3;
export const MAX_PHOTOS_PER_INSPECTION = 20;

/** Storage path for a photo: always inside this inspection's folder, so no record can point at another's file. */
export function photoPath(inspectionId: string, photoId: string): string {
  return `${inspectionId}/${photoId}.jpg`;
}

function photoFinding(inspection: Inspection, findingId: string): Finding | OperationFailure {
  const finding = inspection.findings.find((f) => f.id === findingId);
  if (!finding) return fail("UNKNOWN_FINDING", `No finding '${findingId}'. Use inspection_get_state for ids.`);
  return finding;
}

export function attachPhoto(
  inspection: Inspection,
  property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ finding: Finding; photo: Finding["photos"][number] }> {
  const parsed = AttachPhotoInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);
  const locked = lockedFailure(inspection);
  if (locked) return locked;

  const input = parsed.data;
  const finding = photoFinding(inspection, input.findingId);
  if ("ok" in finding) return finding;
  if (finding.status === "voided") return fail("FINDING_VOIDED", `${finding.id} was removed; photos can't be added to it.`);
  if (finding.photos.some((p) => p.id === input.photoId)) {
    return fail("INVALID_INPUT", `Photo ${input.photoId} is already attached to ${finding.id}.`);
  }
  if (finding.photos.length >= MAX_PHOTOS_PER_FINDING) {
    return fail("LIMIT_REACHED", `${finding.id} already has ${MAX_PHOTOS_PER_FINDING} photos, the most allowed.`);
  }
  const total = inspection.findings.reduce((n, f) => n + f.photos.length, 0);
  if (total >= MAX_PHOTOS_PER_INSPECTION) {
    return fail("LIMIT_REACHED", `This inspection already has ${MAX_PHOTOS_PER_INSPECTION} photos, the most allowed.`);
  }

  const room = findRoom(property, finding.roomId);
  const photo = {
    id: input.photoId,
    path: photoPath(inspection.id, input.photoId),
    caption: input.caption ? normalizeWhitespace(input.caption) : finding.description,
    width: input.width ?? null,
    height: input.height ?? null,
    addedBy: ctx.actor,
    addedAt: ctx.now,
  };
  // Photos are evidence, not a correction: they don't mark the finding "edited".
  const updated: Finding = { ...finding, photos: [...finding.photos, photo] };
  const next = bump(inspection);
  next.findings = inspection.findings.map((f) => (f.id === finding.id ? updated : f));
  next.auditLog = [
    ...inspection.auditLog,
    audit(next, ctx, "photo_added", `Photo added to ${finding.id}${room ? ` in ${room.name}` : ""}`, finding.roomId, finding.id, {
      photoId: photo.id,
    }),
  ];
  return { ok: true, inspection: next, value: { finding: updated, photo }, message: `Photo added to ${finding.id}.` };
}

export function removePhoto(
  inspection: Inspection,
  _property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ finding: Finding; photoId: string; path: string }> {
  const parsed = RemovePhotoInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);
  const locked = lockedFailure(inspection);
  if (locked) return locked;

  const finding = photoFinding(inspection, parsed.data.findingId);
  if ("ok" in finding) return finding;
  const photo = finding.photos.find((p) => p.id === parsed.data.photoId);
  if (!photo) return fail("UNKNOWN_PHOTO", `${finding.id} has no photo '${parsed.data.photoId}'.`);

  const updated: Finding = { ...finding, photos: finding.photos.filter((p) => p.id !== photo.id) };
  const next = bump(inspection);
  next.findings = inspection.findings.map((f) => (f.id === finding.id ? updated : f));
  next.auditLog = [
    ...inspection.auditLog,
    audit(next, ctx, "photo_removed", `Photo removed from ${finding.id}`, finding.roomId, finding.id, { photoId: photo.id }),
  ];
  return { ok: true, inspection: next, value: { finding: updated, photoId: photo.id, path: photo.path }, message: `Photo removed from ${finding.id}.` };
}

export function captionPhoto(
  inspection: Inspection,
  _property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ finding: Finding; photoId: string; caption: string; changed: boolean }> {
  const parsed = CaptionPhotoInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);
  const locked = lockedFailure(inspection);
  if (locked) return locked;

  const finding = photoFinding(inspection, parsed.data.findingId);
  if ("ok" in finding) return finding;
  if (finding.photos.length === 0) return fail("UNKNOWN_PHOTO", `${finding.id} has no photos yet. The inspector adds them with Add photo.`);
  const photo = parsed.data.photoId ? finding.photos.find((p) => p.id === parsed.data.photoId) : finding.photos.at(-1);
  if (!photo) return fail("UNKNOWN_PHOTO", `${finding.id} has no photo '${parsed.data.photoId}'.`);

  const caption = normalizeWhitespace(parsed.data.caption);
  if (caption === photo.caption) {
    return { ok: true, inspection, value: { finding, photoId: photo.id, caption, changed: false }, message: "That caption is already set." };
  }
  const updated: Finding = {
    ...finding,
    photos: finding.photos.map((p) => (p.id === photo.id ? { ...p, caption } : p)),
  };
  const next = bump(inspection);
  next.findings = inspection.findings.map((f) => (f.id === finding.id ? updated : f));
  next.auditLog = [
    ...inspection.auditLog,
    audit(next, ctx, "photo_captioned", `Photo on ${finding.id} captioned "${caption}"`, finding.roomId, finding.id, {
      photoId: photo.id,
      before: photo.caption,
      after: caption,
    }),
  ];
  return { ok: true, inspection: next, value: { finding: updated, photoId: photo.id, caption, changed: true }, message: `Caption set: "${caption}".` };
}

// ---------------------------------------------------------------------------
// Additions (D-052): the inspector asks for a checklist item or room the template lacks.

export const MAX_ADDED_ROOMS = 6;
export const MAX_ADDED_ITEMS_PER_ROOM = 12;
export const DEFAULT_ROOM_ITEM = "General condition";

const DEFAULT_ROOM_ITEM_ID = "general-condition";

/** The labels to copy from another room, or a failure naming the valid rooms. */
function copiedLabels(property: Property, sourceId: string | undefined, targetId: string | null): string[] | OperationFailure {
  if (!sourceId) return [];
  const source = findRoom(property, sourceId);
  if (!source) return unknownRoom(property, sourceId, "Nothing was added.");
  if (source.id === targetId) return fail("INVALID_INPUT", `Can't copy ${source.name}'s items into itself. Nothing was added.`);
  return source.checklist.filter((i) => i.id !== DEFAULT_ROOM_ITEM_ID).map((i) => i.label);
}

/** Removes duplicates by wording, keeping the inspector's order. */
function uniqueLabels(raw: readonly string[]): string[] {
  const out: string[] = [];
  for (const r of raw) {
    const label = tidyLabel(r);
    if (!out.some((l) => sameLabel(l, label))) out.push(label);
  }
  return out;
}

/**
 * Adds one or more checklist items to the ACTIVE room (same rule as findings: what's on screen).
 * Items the room already has are skipped. In a room added during the inspection, the untouched
 * placeholder "General condition" is replaced by the real items.
 */
export function addChecklistItem(
  inspection: Inspection,
  baseProperty: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{
  room: Room;
  item: { id: string; label: string };
  items: { id: string; label: string }[];
  skipped: string[];
  replacedPlaceholder: boolean;
}> {
  const parsed = AddChecklistItemInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);

  const locked = lockedFailure(inspection);
  if (locked) return locked;

  const property = withAdditions(baseProperty, inspection);
  const room = activeRoomOrFailure(inspection, property, parsed.data.roomId, "new checklist item");
  if ("ok" in room) return room;

  const copied = copiedLabels(property, parsed.data.copyItemsFrom, room.id);
  if (!Array.isArray(copied)) return copied;
  const wanted = uniqueLabels(parsed.data.label ? [parsed.data.label] : (parsed.data.labels ?? copied));
  if (wanted.length === 0) return fail("INVALID_INPUT", "That room has no checklist items to copy. Nothing was added.");

  const taken = room.checklist.map((i) => i.id);
  const added: { id: string; label: string }[] = [];
  const skipped: string[] = [];
  for (const label of wanted) {
    const slug = slugify(label.replace(/^the\s+/i, ""), "item", 44);
    // Same words, or the same id as an existing item ("the closet" vs "Closet & doors" / closet).
    const existing = room.checklist.find((i) => sameLabel(i.label, label) || i.id === slug);
    if (existing) {
      if (wanted.length === 1) {
        return fail("ITEM_EXISTS", `${room.name} already has "${existing.label}" (id ${existing.id}). Use that item. Nothing was added.`);
      }
      skipped.push(existing.label);
      continue;
    }
    const id = uniqueId(slug, taken);
    taken.push(id);
    added.push({ id, label });
  }
  if (added.length === 0) return fail("ITEM_EXISTS", `${room.name} already has all of those items. Nothing was added.`);

  // The placeholder goes only if it's untouched: still pending, no finding ever pointed at it.
  const placeholder =
    isAddedRoom(inspection, room.id) &&
    room.checklist.length === 1 &&
    room.checklist[0]!.id === DEFAULT_ROOM_ITEM_ID &&
    itemStatus(inspection, room.id, DEFAULT_ROOM_ITEM_ID) === "pending" &&
    !inspection.findings.some((f) => f.roomId === room.id && f.checklistItemId === DEFAULT_ROOM_ITEM_ID);

  const keptHere = inspection.customItems.filter((c) => c.roomId === room.id && !(placeholder && c.id === DEFAULT_ROOM_ITEM_ID)).length;
  if (keptHere + added.length > MAX_ADDED_ITEMS_PER_ROOM) {
    return fail(
      "LIMIT_REACHED",
      `${room.name} can have at most ${MAX_ADDED_ITEMS_PER_ROOM} added items; this would make ${keptHere + added.length}. Nothing was added.`,
    );
  }

  const next = bump(inspection);
  next.customItems = [
    ...inspection.customItems.filter((c) => !(placeholder && c.roomId === room.id && c.id === DEFAULT_ROOM_ITEM_ID)),
    ...added.map((a) => ({ roomId: room.id, ...a, addedBy: ctx.actor, addedAt: ctx.now })),
  ];
  next.rooms = inspection.rooms.map((rs) =>
    rs.roomId === room.id
      ? {
          ...rs,
          checklist: [
            ...rs.checklist.filter((c) => !(placeholder && c.itemId === DEFAULT_ROOM_ITEM_ID)),
            ...added.map((a) => ({ itemId: a.id, status: "pending" as const, note: null })),
          ],
        }
      : rs,
  );
  next.auditLog = [
    ...inspection.auditLog,
    ...added.map((a, n) =>
      audit(
        next,
        ctx,
        "checklist_item_added",
        `Added "${a.label}" to the ${room.name} checklist${placeholder && n === 0 ? ` (replacing "${DEFAULT_ROOM_ITEM}")` : ""}`,
        room.id,
        null,
        { itemId: a.id, label: a.label, ...(parsed.data.copyItemsFrom ? { copiedFrom: parsed.data.copyItemsFrom } : {}) },
      ),
    ),
  ];
  const names = added.map((a) => `"${a.label}"`).join(", ");
  return {
    ok: true,
    inspection: next,
    value: { room, item: added[0]!, items: added, skipped, replacedPlaceholder: placeholder },
    message:
      (added.length === 1 ? `Added ${names} to the ${room.name} checklist (pending).` : `Added ${added.length} items to the ${room.name} checklist (pending): ${names}.`) +
      (placeholder ? ` "${DEFAULT_ROOM_ITEM}" was replaced.` : "") +
      (skipped.length ? ` Already there, skipped: ${skipped.join(", ")}.` : ""),
  };
}

/** Adds a room to this inspection and makes it the active room. */
export function addRoom(
  inspection: Inspection,
  baseProperty: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ room: Room }> {
  const parsed = AddRoomInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);

  const locked = lockedFailure(inspection);
  if (locked) return locked;

  const property = withAdditions(baseProperty, inspection);
  const name = tidyLabel(parsed.data.name);
  const slug = slugify(name, "room");
  const existing = property.rooms.find((r) => sameLabel(r.name, name) || r.id === slug);
  if (existing) {
    return fail("ROOM_EXISTS", `${existing.name} is already part of this inspection (id ${existing.id}). Select it instead. Nothing was added.`);
  }
  if (inspection.customRooms.length >= MAX_ADDED_ROOMS) {
    return fail("LIMIT_REACHED", `This inspection already has ${MAX_ADDED_ROOMS} added rooms, the most allowed. Nothing was added.`);
  }

  const copied = copiedLabels(property, parsed.data.copyItemsFrom, null);
  if (!Array.isArray(copied)) return copied;
  const named = uniqueLabels([...copied, ...(parsed.data.items ?? [])]);
  const labels = named.length ? named : [DEFAULT_ROOM_ITEM];
  if (labels.length > MAX_ADDED_ITEMS_PER_ROOM) {
    return fail("LIMIT_REACHED", `A room can have at most ${MAX_ADDED_ITEMS_PER_ROOM} items; this would make ${labels.length}. Nothing was added.`);
  }
  const id = uniqueId(slug, property.rooms.map((r) => r.id));
  const ids: string[] = [];
  for (const label of labels) ids.push(uniqueId(slugify(label, "item", 44), ids));
  const checklist = labels.map((label, i) => ({ id: ids[i]!, label }));

  const next = bump(inspection);
  next.customRooms = [...inspection.customRooms, { id, name, addedBy: ctx.actor, addedAt: ctx.now }];
  next.customItems = [
    ...inspection.customItems,
    ...checklist.map((item) => ({ roomId: id, ...item, addedBy: ctx.actor, addedAt: ctx.now })),
  ];
  next.rooms = [...inspection.rooms, { roomId: id, checklist: checklist.map((item) => ({ itemId: item.id, status: "pending" as const, note: null })) }];
  next.activeRoomId = id;
  next.status = inspection.status === "not_started" ? "in_progress" : inspection.status;
  next.auditLog = [
    ...inspection.auditLog,
    audit(
      next,
      ctx,
      "room_added",
      `Added ${name} with ${labels.length} checklist item${labels.length === 1 ? "" : "s"}${parsed.data.copyItemsFrom ? ` (copied from ${findRoom(property, parsed.data.copyItemsFrom)!.name})` : ""}`,
      id,
      null,
      { items: labels, ...(parsed.data.copyItemsFrom ? { copiedFrom: parsed.data.copyItemsFrom } : {}) },
    ),
  ];
  const room = { id, name, checklist };
  return {
    ok: true,
    inspection: next,
    value: { room },
    message: `Added ${name} with ${labels.length === 1 ? "one item" : `${labels.length} items`} (${labels.join(", ")}). ${name} is now the active room.`,
  };
}

/** Per-room and overall checklist progress (an item is resolved when it is not pending). */
export function getProgress(inspection: Inspection, baseProperty: Property) {
  const property = withAdditions(baseProperty, inspection);
  const pendingItems: { roomId: RoomId; roomName: string; itemId: string; label: string }[] = [];
  const rooms = property.rooms.map((room) => {
    let resolved = 0;
    for (const item of room.checklist) {
      if (itemStatus(inspection, room.id, item.id) === "pending") {
        pendingItems.push({ roomId: room.id, roomName: room.name, itemId: item.id, label: item.label });
      } else resolved += 1;
    }
    return { roomId: room.id, resolved, total: room.checklist.length, complete: resolved === room.checklist.length };
  });
  const total = rooms.reduce((n, r) => n + r.total, 0);
  const resolved = rooms.reduce((n, r) => n + r.resolved, 0);
  return { rooms, resolved, total, pendingItems, readyForReview: pendingItems.length === 0 };
}

/** Compact, serializable view of the inspection, used by the agent tool + resource. */
export function getInspectionSnapshot(inspection: Inspection, baseProperty: Property) {
  const property = withAdditions(baseProperty, inspection);
  const addedItem = (roomId: string, itemId: string) => inspection.customItems.some((c) => c.roomId === roomId && c.id === itemId);
  const activeRoom = inspection.activeRoomId ? findRoom(property, inspection.activeRoomId) : undefined;
  const progress = getProgress(inspection, property);
  return {
    property: { name: property.name, isFictional: property.isFictional },
    inspection: { id: inspection.id, type: inspection.type, status: inspection.status, version: inspection.version },
    activeRoom: activeRoom ? { id: activeRoom.id, name: activeRoom.name } : null,
    validSeverities: SEVERITIES,
    progress: {
      resolvedItems: progress.resolved,
      totalItems: progress.total,
      readyForReview: progress.readyForReview,
      pendingItems: progress.pendingItems.map((p) => `${p.roomName}: ${p.label}`),
    },
    rooms: property.rooms.map((room) => {
      const roomProgress = progress.rooms.find((r) => r.roomId === room.id)!;
      return {
        id: room.id,
        name: room.name,
        ...(inspection.customRooms.some((r) => r.id === room.id) ? { addedDuringInspection: true } : {}),
        complete: roomProgress.complete,
        checklist: room.checklist.map((item) => ({
          id: item.id,
          label: item.label,
          status: itemStatus(inspection, room.id, item.id),
          ...(addedItem(room.id, item.id) ? { added: true } : {}),
        })),
        openFindingCount: inspection.findings.filter((f) => f.roomId === room.id && f.status === "active").length,
      };
    }),
    // Voided findings are listed (honest record) but clearly marked.
    findings: inspection.findings.map((f) => ({
      id: f.id,
      roomId: f.roomId,
      checklistItemId: f.checklistItemId,
      description: f.description,
      severity: f.severity,
      status: f.status,
      basis: f.basis,
      recordedBy: f.recordedBy,
      ...(f.photos.length ? { photos: f.photos.map((p) => ({ id: p.id, caption: p.caption })) } : {}),
      ...(f.voided ? { voidedReason: f.voided.reason } : {}),
    })),
  };
}

export type InspectionSnapshot = ReturnType<typeof getInspectionSnapshot>;

// ---------------------------------------------------------------------------
// Report details (D-079): cover details and signers. Inspector only; editable until approved.

const DETAIL_LABELS: Record<keyof Inspection["details"], string> = {
  inspectedOn: "inspection date",
  inspectorName: "inspector",
  inspectorLicense: "license number",
  tenantNames: "tenants",
  landlordName: "landlord / manager",
  clientName: "client",
};

export function setReportDetails(
  inspection: Inspection,
  _property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ details: Inspection["details"]; changed: boolean; fields: string[] }> {
  const parsed = SetReportDetailsInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);
  if (ctx.actor !== "inspector") return fail("TRANSITION_NOT_ALLOWED", "Only the inspector can change the report details.");
  if (inspection.status === "approved") return fail("INSPECTION_LOCKED", "This inspection is approved, so its report details can't change.");

  const details = { ...inspection.details };
  const fields: (keyof Inspection["details"])[] = [];
  for (const key of Object.keys(DETAIL_LABELS) as (keyof Inspection["details"])[]) {
    if (!(key in parsed.data)) continue;
    const raw = parsed.data[key];
    const value = raw == null ? null : normalizeWhitespace(raw) || null;
    if (value !== details[key]) {
      details[key] = value;
      fields.push(key);
    }
  }
  if (fields.length === 0) {
    return { ok: true, inspection, value: { details, changed: false, fields: [] }, message: "The report details are unchanged." };
  }
  const next = bump(inspection);
  next.details = details;
  const names = fields.map((f) => DETAIL_LABELS[f]);
  next.auditLog = [
    ...inspection.auditLog,
    audit(next, ctx, "report_details_updated", `Report details updated: ${names.join(", ")}`, null, null, { fields }),
  ];
  return { ok: true, inspection: next, value: { details, changed: true, fields }, message: `Saved the report details (${names.join(", ")}).` };
}

// ---------------------------------------------------------------------------
// Move-in baseline (D-080). The server builds the frozen snapshot from the member's own move-in inspection
// and passes it here; the browser never supplies baseline content.

export const BASELINE_TYPES = new Set<Inspection["type"]>(["move_out", "annual"]);

export function setBaseline(
  inspection: Inspection,
  _property: Property,
  rawInput: unknown,
  ctx: OperationContext,
): OperationResult<{ linked: boolean; changed: boolean }> {
  const parsed = SetBaselineInputSchema.safeParse(rawInput);
  if (!parsed.success) return validationFailure(parsed.error);
  if (ctx.actor !== "inspector") return fail("TRANSITION_NOT_ALLOWED", "Only the inspector can choose the move-in to compare with.");
  if (inspection.status === "approved") return fail("INSPECTION_LOCKED", "This inspection is approved, so its move-in comparison can't change.");
  if (!BASELINE_TYPES.has(inspection.type)) {
    return fail("INVALID_INPUT", "Only move-out and annual inspections can be compared with a move-in.");
  }
  const baseline = parsed.data.baseline;
  if (baseline && baseline.inspectionId === inspection.id) return fail("INVALID_INPUT", "An inspection can't be compared with itself.");
  if (!baseline && !inspection.baseline) {
    return { ok: true, inspection, value: { linked: false, changed: false }, message: "No move-in comparison is set." };
  }
  const next = bump(inspection);
  next.baseline = baseline;
  next.auditLog = [
    ...inspection.auditLog,
    baseline
      ? audit(next, ctx, "baseline_linked", `Compared with the move-in inspection of ${baseline.propertyName} (${baseline.inspectedOn}, v${baseline.version})`, null, null, { baselineInspectionId: baseline.inspectionId })
      : audit(next, ctx, "baseline_removed", "Move-in comparison removed", null, null),
  ];
  return {
    ok: true,
    inspection: next,
    value: { linked: Boolean(baseline), changed: true },
    message: baseline ? `Now comparing with the move-in of ${baseline.inspectedOn}.` : "Removed the move-in comparison.",
  };
}

// ---------------------------------------------------------------------------
// helpers

function bump(inspection: Inspection): Inspection {
  return { ...inspection, sequence: inspection.sequence + 1, version: inspection.version + 1 };
}

function itemStatus(inspection: Inspection, roomId: RoomId, itemId: string): ChecklistItemStatus {
  return inspection.rooms.find((r) => r.roomId === roomId)?.checklist.find((c) => c.itemId === itemId)?.status ?? "pending";
}

function activeFindingsFor(inspection: Inspection, roomId: RoomId, itemId: string): Finding[] {
  return inspection.findings.filter((f) => f.status === "active" && f.roomId === roomId && f.checklistItemId === itemId);
}

function itemNote(inspection: Inspection, roomId: RoomId, itemId: string): string | null {
  return inspection.rooms.find((r) => r.roomId === roomId)?.checklist.find((c) => c.itemId === itemId)?.note ?? null;
}

/** Sets an item's status; the limitation note is kept only with not_inspected (D-072). */
function withItemStatus(rooms: Inspection["rooms"], roomId: RoomId, itemId: string, status: ChecklistItemStatus, note: string | null = null) {
  return rooms.map((rs) =>
    rs.roomId !== roomId
      ? rs
      : { ...rs, checklist: rs.checklist.map((c) => (c.itemId === itemId ? { ...c, status, note: status === "not_inspected" ? note : null } : c)) },
  );
}

/**
 * After a finding is moved or voided: an item with open findings is 'attention'; an item that
 * was 'attention' only because of findings and now has none goes back to 'pending' (re-check).
 */
function recomputeItems(next: Inspection, roomId: RoomId, itemIds: (string | null)[]) {
  let rooms = next.rooms;
  for (const itemId of new Set(itemIds.filter((id): id is string => Boolean(id)))) {
    const hasOpen = activeFindingsFor(next, roomId, itemId).length > 0;
    const current = itemStatus({ ...next, rooms }, roomId, itemId);
    if (hasOpen && current !== "attention") rooms = withItemStatus(rooms, roomId, itemId, "attention");
    if (!hasOpen && current === "attention") rooms = withItemStatus(rooms, roomId, itemId, "pending");
  }
  return rooms;
}

function activeRoomOrFailure(
  inspection: Inspection,
  property: Property,
  requestedRoomId: RoomId | undefined,
  what: string,
): Room | OperationFailure {
  if (!inspection.activeRoomId) return fail("NO_ACTIVE_ROOM", "No room is active. Select the room first (inspection_select_room).");
  const room = findRoom(property, inspection.activeRoomId)!;
  if (requestedRoomId && requestedRoomId !== room.id) {
    const requested = findRoom(property, requestedRoomId);
    if (!requested) return unknownRoom(property, requestedRoomId, "Nothing was changed.");
    return fail(
      "ROOM_NOT_ACTIVE",
      `The active room is ${room.name}, but the ${what} was for ${requested?.name ?? requestedRoomId}. Select that room first with inspection_select_room, or ask which room they mean. Nothing was changed.`,
    );
  }
  return room;
}

function audit(
  next: Inspection,
  ctx: OperationContext,
  action: AuditEvent["action"],
  summary: string,
  roomId: RoomId | null,
  findingId: string | null,
  details?: Record<string, unknown>,
): AuditEvent {
  return {
    id: `evt-${String(next.sequence).padStart(4, "0")}`,
    ...(details ? { details } : {}),
    at: ctx.now,
    actor: ctx.actor,
    action,
    summary,
    roomId,
    findingId,
  };
}

function lockedFailure(inspection: Inspection): OperationFailure | null {
  if (inspection.status === "ready_for_review" || inspection.status === "approved") {
    return fail("INSPECTION_LOCKED", `Inspection is ${inspection.status} and can no longer be edited.`);
  }
  return null;
}

/** Room ids are open slugs now (D-052), so an id that isn't in this inspection is rejected here. */
function unknownRoom(property: Property, roomId: string, tail: string): OperationFailure {
  return fail(
    "UNKNOWN_ROOM",
    `"${roomId}" isn't a room in this inspection. Valid rooms: ${property.rooms.map((r) => r.id).join(", ")}. ` +
      `If the inspector wants to add it, use inspection_add_room. ${tail}`,
  );
}

function fail(code: OperationFailure["code"], message: string): OperationFailure {
  return { ok: false, code, message };
}

function validationFailure(error: z.ZodError): OperationFailure {
  const roomIssue = error.issues.find((issue) => issue.path[0] === "roomId");
  const details = error.issues
    .slice(0, 4)
    .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
    .join("; ");
  return fail(roomIssue ? "UNKNOWN_ROOM" : "INVALID_INPUT", `Invalid input — ${details}`);
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeForComparison(value: string): string {
  return normalizeWhitespace(value).toLowerCase().replace(/[.!?]+$/, "");
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
