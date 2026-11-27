import type { z } from "zod";
import type {
  ActorSchema,
  AuditEventSchema,
  ChecklistItemDefinitionSchema,
  ChecklistItemStatusSchema,
  FindingSchema,
  GetStateInputSchema,
  InspectionSchema,
  InspectionStatusSchema,
  PropertySchema,
  RecordFindingInputSchema,
  RoomIdSchema,
  RoomSchema,
  SelectRoomInputSchema,
  SeveritySchema,
} from "./schemas";

export type RoomId = z.infer<typeof RoomIdSchema>;
export type Severity = z.infer<typeof SeveritySchema>;
export type InspectionStatus = z.infer<typeof InspectionStatusSchema>;
export type Actor = z.infer<typeof ActorSchema>;
export type ChecklistItem = z.infer<typeof ChecklistItemDefinitionSchema>;
export type ChecklistItemStatus = z.infer<typeof ChecklistItemStatusSchema>;
export type Room = z.infer<typeof RoomSchema>;
export type Property = z.infer<typeof PropertySchema>;
export type Finding = z.infer<typeof FindingSchema>;
export type Photo = Finding["photos"][number];
export type AuditEvent = z.infer<typeof AuditEventSchema>;
export type Inspection = z.infer<typeof InspectionSchema>;

export type SelectRoomInput = z.infer<typeof SelectRoomInputSchema>;
export type RecordFindingInput = z.infer<typeof RecordFindingInputSchema>;
export type GetStateInput = z.infer<typeof GetStateInputSchema>;

export type OperationErrorCode =
  | "INVALID_INPUT"
  | "UNKNOWN_ROOM"
  | "UNKNOWN_CHECKLIST_ITEM"
  | "NO_ACTIVE_ROOM"
  | "ROOM_NOT_ACTIVE"
  | "INSPECTION_LOCKED"
  | "UNAVAILABLE"
  | "CONFLICT"
  | "UNKNOWN_FINDING"
  | "FINDING_VOIDED"
  | "ITEM_HAS_FINDINGS"
  | "NOT_READY"
  | "TRANSITION_NOT_ALLOWED"
  | "ROOM_EXISTS"
  | "ITEM_EXISTS"
  | "LIMIT_REACHED"
  | "UNKNOWN_PHOTO";

export type OperationSuccess<T> = {
  ok: true;
  inspection: Inspection;
  value: T;
  message: string;
};

export type OperationFailure = {
  ok: false;
  code: OperationErrorCode;
  message: string;
};

export type OperationResult<T> = OperationSuccess<T> | OperationFailure;

/** Context injected into every operation so the engine stays pure and deterministic. */
export type OperationContext = {
  actor: Actor;
  /** ISO timestamp. Injected (not read from the clock) for determinism in tests. */
  now: string;
};
