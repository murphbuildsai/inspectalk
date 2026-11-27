import type { z } from "zod";
import {
  ROOM_IDS,
  RecordFindingInputSchema,
  SEVERITIES,
  SelectRoomInputSchema,
} from "./schemas";
import type {
  AuditEvent,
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

export function createInspection(property: Property, ctx: OperationContext): Inspection {
  return {
    id: `insp-${property.id}-001`,
    propertyId: property.id,
    type: "move_out",
    status: "not_started",
    activeRoomId: null,
    rooms: property.rooms.map((room) => ({
      roomId: room.id,
      checklist: room.checklist.map((item) => ({ itemId: item.id, status: "pending" as const })),
    })),
    findings: [],
    auditLog: [
      {
        id: "evt-0000",
        at: ctx.now,
        actor: ctx.actor,
        action: "inspection_started",
        summary: `Move-out inspection opened for ${property.name}`,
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
  if (!room) return fail("UNKNOWN_ROOM", `Unknown room. Valid rooms: ${ROOM_IDS.join(", ")}.`);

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
  if (!room) return fail("UNKNOWN_ROOM", `Unknown room. Valid rooms: ${ROOM_IDS.join(", ")}.`);

  if (input.roomId && input.roomId !== activeRoomId) {
    const requested = findRoom(property, input.roomId);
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

/** Compact, serializable view of the inspection, used by the agent tool + resource. */
export function getInspectionSnapshot(inspection: Inspection, property: Property) {
  const activeRoom = inspection.activeRoomId ? findRoom(property, inspection.activeRoomId) : undefined;
  return {
    property: { name: property.name, isFictional: property.isFictional },
    inspection: { id: inspection.id, type: inspection.type, status: inspection.status, version: inspection.version },
    activeRoom: activeRoom ? { id: activeRoom.id, name: activeRoom.name } : null,
    validSeverities: SEVERITIES,
    rooms: property.rooms.map((room) => {
      const state = inspection.rooms.find((rs) => rs.roomId === room.id);
      return {
        id: room.id,
        name: room.name,
        checklist: room.checklist.map((item) => ({
          id: item.id,
          label: item.label,
          status: state?.checklist.find((c) => c.itemId === item.id)?.status ?? "pending",
        })),
        findingCount: inspection.findings.filter((f) => f.roomId === room.id).length,
      };
    }),
    findings: inspection.findings.map((f) => ({
      id: f.id,
      roomId: f.roomId,
      checklistItemId: f.checklistItemId,
      description: f.description,
      severity: f.severity,
      basis: f.basis,
      recordedBy: f.recordedBy,
    })),
  };
}

export type InspectionSnapshot = ReturnType<typeof getInspectionSnapshot>;

// ---------------------------------------------------------------------------
// helpers

function bump(inspection: Inspection): Inspection {
  return { ...inspection, sequence: inspection.sequence + 1, version: inspection.version + 1 };
}

function audit(
  next: Inspection,
  ctx: OperationContext,
  action: AuditEvent["action"],
  summary: string,
  roomId: RoomId | null,
  findingId: string | null,
): AuditEvent {
  return {
    id: `evt-${String(next.sequence).padStart(4, "0")}`,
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
