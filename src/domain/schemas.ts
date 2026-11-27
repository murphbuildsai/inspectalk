import { z } from "zod";

/**
 * Inspection domain schemas — the single source of truth for runtime validation
 * and (via z.infer) for the shared TypeScript types in ./types.ts.
 */

export const ROOM_IDS = ["living-room", "kitchen", "bedroom", "bathroom"] as const;
export const RoomIdSchema = z.enum(ROOM_IDS);

export const SEVERITIES = ["cosmetic", "minor", "moderate", "major"] as const;
export const SeveritySchema = z.enum(SEVERITIES);

export const InspectionStatusSchema = z.enum([
  "not_started",
  "in_progress",
  "ready_for_review",
  "approved",
]);

export const InspectionTypeSchema = z.enum(["move_in", "move_out"]);

/** Who performed an operation. Manual UI controls and Avery's tools share one engine. */
export const ActorSchema = z.enum(["inspector", "avery"]);

export const ChecklistItemStatusSchema = z.enum(["pending", "satisfactory", "attention"]);

export const ChecklistItemDefinitionSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,48}$/),
  label: z.string().min(1).max(80),
});

export const RoomSchema = z.object({
  id: RoomIdSchema,
  name: z.string().min(1).max(40),
  checklist: z.array(ChecklistItemDefinitionSchema).min(1),
});

export const PropertySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** Fictional, development-only address. Never real tenant/property data. */
  addressLabel: z.string().min(1),
  isFictional: z.literal(true),
  rooms: z.array(RoomSchema).min(1),
});

export const ChecklistItemStateSchema = z.object({
  itemId: z.string(),
  status: ChecklistItemStatusSchema,
});

export const RoomStateSchema = z.object({
  roomId: RoomIdSchema,
  checklist: z.array(ChecklistItemStateSchema),
});

/**
 * A finding is always an observation REPORTED by the human inspector.
 * `basis` makes that explicit so Avery can never present a finding as
 * something she verified herself.
 */
export const FindingSchema = z.object({
  id: z.string(),
  roomId: RoomIdSchema,
  checklistItemId: z.string().nullable(),
  description: z.string().min(3).max(280),
  severity: SeveritySchema,
  basis: z.literal("reported_by_inspector"),
  recordedBy: ActorSchema,
  recordedAt: z.string().datetime(),
});

export const AuditActionSchema = z.enum([
  "inspection_started",
  "room_selected",
  "finding_recorded",
  "finding_duplicate_ignored",
]);

export const AuditEventSchema = z.object({
  id: z.string(),
  at: z.string().datetime(),
  actor: ActorSchema,
  action: AuditActionSchema,
  summary: z.string(),
  roomId: RoomIdSchema.nullable(),
  findingId: z.string().nullable(),
});

export const InspectionSchema = z.object({
  id: z.string(),
  propertyId: z.string(),
  type: InspectionTypeSchema,
  status: InspectionStatusSchema,
  activeRoomId: RoomIdSchema.nullable(),
  rooms: z.array(RoomStateSchema),
  findings: z.array(FindingSchema),
  auditLog: z.array(AuditEventSchema),
  /** Monotonic counter used for deterministic IDs. */
  sequence: z.number().int().nonnegative(),
  /** Incremented on every successful mutation (optimistic-concurrency ready for Phase 2). */
  version: z.number().int().nonnegative(),
});

// ---------------------------------------------------------------------------
// Operation inputs — shared by manual UI controls and Edge MCP tools.
// ---------------------------------------------------------------------------

export const SelectRoomInputSchema = z
  .object({
    roomId: RoomIdSchema.describe(
      "The room to make active. One of: living-room, kitchen, bedroom, bathroom.",
    ),
  })
  .strict();

export const RecordFindingInputSchema = z
  .object({
    roomId: RoomIdSchema.optional().describe(
      "Room the inspector is talking about. Findings are recorded only in the ACTIVE room; if this differs from the active room the call is rejected (select the room first).",
    ),
    checklistItemId: z
      .string()
      .regex(/^[a-z0-9-]{1,48}$/)
      .optional()
      .describe(
        "Optional checklist item id from inspection_get_state (e.g. 'cabinets'). Omit if no item fits.",
      ),
    description: z
      .string()
      .trim()
      .min(3)
      .max(280)
      .describe(
        "Concise description of what the inspector reported, in their words (e.g. 'Scratched cabinet door').",
      ),
    severity: SeveritySchema.describe(
      "Severity stated or confirmed by the inspector: cosmetic, minor, moderate, or major.",
    ),
  })
  .strict();

export const GetStateInputSchema = z.object({}).strict();
