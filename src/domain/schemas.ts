import { z } from "zod";

/**
 * Inspection domain schemas — the single source of truth for runtime validation
 * and (via z.infer) for the shared TypeScript types in ./types.ts.
 */

/** The four rooms on Westbrook's floor plan. Rooms added during an inspection get slug ids (D-052). */
export const ROOM_IDS = ["living-room", "kitchen", "bedroom", "bathroom"] as const;
export const RoomIdSchema = z.string().regex(/^[a-z0-9-]{1,40}$/, "Room ids are lowercase slugs, e.g. kitchen or laundry-room.");

export const SEVERITIES = ["cosmetic", "minor", "moderate", "major"] as const;
export const SeveritySchema = z.enum(SEVERITIES);

export const InspectionStatusSchema = z.enum([
  "not_started",
  "in_progress",
  "ready_for_review",
  "approved",
]);

/** Template kinds (D-072). Older inspections are move_out. */
export const InspectionTypeSchema = z.enum(["move_in", "move_out", "annual", "home_inspection", "custom"]);

/** Who performed an operation. Manual UI controls and Avery's tools share one engine. */
export const ActorSchema = z.enum(["inspector", "avery"]);

/** not_inspected (D-072): the inspector could not inspect it, with a reason (e.g. "Attic viewed from the hatch only"). */
export const ChecklistItemStatusSchema = z.enum(["pending", "satisfactory", "attention", "not_inspected"]);
export const LimitationNoteSchema = z.string().trim().min(3).max(160);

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
  /** Address or unit as the inspector typed it. Westbrook's is fictional. */
  addressLabel: z.string().min(1).max(160),
  /** True only for the Westbrook demo property (D-072). */
  isFictional: z.boolean().default(false),
  rooms: z.array(RoomSchema).min(1).max(30),
});

export const ChecklistItemStateSchema = z.object({
  itemId: z.string(),
  status: ChecklistItemStatusSchema,
  /** Why it wasn't inspected (only with not_inspected). Default keeps earlier inspections loadable. */
  note: LimitationNoteSchema.nullable().default(null),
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
export const FindingStatusSchema = z.enum(["active", "voided"]);

/** Photo evidence (D-058). The file lives in private storage at `path`; the record keeps who added it and its caption. */
export const PhotoIdSchema = z.string().regex(/^pho-[a-z0-9]{8,32}$/).describe("Photo id from inspection_get_state, e.g. 'pho-1a2b3c4d5e6f'.");
export const PhotoSchema = z.object({
  id: PhotoIdSchema,
  path: z.string().min(1).max(200),
  caption: z.string().min(1).max(140),
  width: z.number().int().positive().max(10000).nullable().default(null),
  height: z.number().int().positive().max(10000).nullable().default(null),
  addedBy: ActorSchema,
  addedAt: z.string().datetime(),
});

export const FindingSchema = z.object({
  id: z.string(),
  roomId: RoomIdSchema,
  checklistItemId: z.string().nullable(),
  description: z.string().min(3).max(280),
  severity: SeveritySchema,
  basis: z.literal("reported_by_inspector"),
  recordedBy: ActorSchema,
  recordedAt: z.string().datetime(),
  // Phase 3 fields. Defaults keep inspections saved before Phase 3 loadable.
  status: FindingStatusSchema.default("active"),
  updatedAt: z.string().datetime().nullable().default(null),
  voided: z
    .object({ reason: z.string().min(3).max(200), at: z.string().datetime(), by: ActorSchema })
    .nullable()
    .default(null),
  /** Photo evidence (D-058). Default keeps earlier inspections loadable. */
  photos: z.array(PhotoSchema).max(3).default([]),
});

export const AuditActionSchema = z.enum([
  "inspection_started",
  "room_selected",
  "finding_recorded",
  "finding_duplicate_ignored",
  "finding_updated",
  "finding_voided",
  "checklist_status_set",
  "status_changed",
  "report_approved",
  "room_added",
  "checklist_item_added",
  "photo_added",
  "photo_removed",
  "photo_captioned",
  "report_details_updated",
  "baseline_linked",
  "baseline_removed",
]);

export const AuditEventSchema = z.object({
  id: z.string(),
  at: z.string().datetime(),
  actor: ActorSchema,
  action: AuditActionSchema,
  summary: z.string(),
  roomId: RoomIdSchema.nullable(),
  findingId: z.string().nullable(),
  /** Before/after values for edits (Phase 3). */
  details: z.record(z.string(), z.unknown()).optional(),
});

/** Rooms and checklist items added during this inspection (by voice or by hand). Base rooms stay in the property. */
export const CustomRoomSchema = z.object({
  id: RoomIdSchema,
  name: z.string().min(1).max(40),
  addedBy: ActorSchema,
  addedAt: z.string().datetime(),
});

export const CustomItemSchema = z.object({
  roomId: RoomIdSchema,
  id: z.string().regex(/^[a-z0-9-]{1,48}$/),
  label: z.string().min(1).max(80),
  addedBy: ActorSchema,
  addedAt: z.string().datetime(),
});

/** Cover details for the report (D-079): when, who inspected, and the parties who sign. Set by the inspector only. */
const DetailText = (max: number) => z.string().trim().max(max).nullable();
export const ReportDetailsSchema = z.object({
  inspectedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  inspectorName: DetailText(80),
  inspectorLicense: DetailText(40),
  tenantNames: DetailText(160),
  landlordName: DetailText(80),
  clientName: DetailText(80),
});
export const EMPTY_REPORT_DETAILS = {
  inspectedOn: null,
  inspectorName: null,
  inspectorLicense: null,
  tenantNames: null,
  landlordName: null,
  clientName: null,
} as const;

/**
 * Move-in baseline (D-080): a frozen copy of an earlier move-in inspection's results, taken when the inspector
 * links it. Frozen on purpose: the comparison in a move-out report must not change if the move-in is edited later.
 */
export const BaselineItemSchema = z.object({
  roomId: z.string().max(48),
  itemId: z.string().max(48),
  roomName: z.string().max(80),
  itemLabel: z.string().max(80),
  status: ChecklistItemStatusSchema,
  note: z.string().max(500).nullable(),
  findings: z
    .array(z.object({ id: z.string().max(40), description: z.string().max(500), severity: SeveritySchema }))
    .max(40),
});
export const BaselineSchema = z.object({
  inspectionId: z.string().min(1).max(80),
  propertyName: z.string().max(80),
  inspectedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: InspectionStatusSchema,
  approvedBy: z.string().max(60).nullable(),
  approvedAt: z.string().datetime().nullable(),
  version: z.number().int().nonnegative(),
  linkedAt: z.string().datetime(),
  items: z.array(BaselineItemSchema).max(400),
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
  /** Human approval of the report (Phase 4). Never set by Avery. */
  approval: z
    .object({ approvedBy: z.string().min(1).max(60), approvedAt: z.string().datetime() })
    .nullable()
    .default(null),
  /** Additions (D-052). Defaults keep earlier inspections loadable. */
  customRooms: z.array(CustomRoomSchema).max(6).default([]),
  customItems: z.array(CustomItemSchema).max(60).default([]),
  /**
   * The property and its rooms as created from a template (D-072). Absent on inspections made before
   * templates: those use the Westbrook demo property (see propertyOf).
   */
  property: PropertySchema.optional(),
  templateId: z.string().max(80).nullable().default(null),
  /** Report cover details and signers (D-079). Default keeps earlier inspections loadable. */
  details: ReportDetailsSchema.default({ ...EMPTY_REPORT_DETAILS }),
  /** Move-in baseline for move-out and annual inspections (D-080). */
  baseline: BaselineSchema.nullable().default(null),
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
      "Room id from inspection_get_state: living-room, kitchen, bedroom, bathroom, or a room added during this inspection.",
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

const ItemIdSchema = z.string().regex(/^[a-z0-9-]{1,48}$/);
const FindingIdSchema = z.string().regex(/^fnd-\d{4}$/).describe("Finding id from inspection_get_state, e.g. 'fnd-0007'.");

export const SetChecklistStatusInputSchema = z
  .object({
    roomId: RoomIdSchema.optional().describe(
      "Room the inspector is talking about. Must be the ACTIVE room; otherwise the call is rejected (select the room first).",
    ),
    checklistItemId: ItemIdSchema.describe("Checklist item id in the active room, from inspection_get_state (e.g. 'toilet')."),
    status: ChecklistItemStatusSchema.describe(
      "satisfactory = inspector said it's fine/no issues; attention = needs attention; pending = not yet checked; " +
        "not_inspected = the inspector could not inspect it (needs a note saying why).",
    ),
    note: LimitationNoteSchema.optional().describe(
      "Required with not_inspected: the inspector's reason in their words, e.g. 'Attic viewed from the hatch only'. Ignored otherwise.",
    ),
  })
  .strict();

export const UpdateFindingInputSchema = z
  .object({
    findingId: FindingIdSchema,
    description: z.string().trim().min(3).max(280).optional().describe("Corrected description, in the inspector's words."),
    severity: SeveritySchema.optional().describe("Corrected severity stated by the inspector."),
    checklistItemId: ItemIdSchema.nullable()
      .optional()
      .describe("Move the finding to another checklist item in the SAME room (or null for none)."),
  })
  .strict()
  .refine((v) => v.description !== undefined || v.severity !== undefined || v.checklistItemId !== undefined, {
    message: "Provide at least one of description, severity or checklistItemId.",
  });

export const VoidFindingInputSchema = z
  .object({
    findingId: FindingIdSchema,
    reason: z.string().trim().min(3).max(200).describe("Why the inspector wants it removed, in their words."),
  })
  .strict();

export const SetInspectionStatusInputSchema = z
  .object({
    status: z.enum(["ready_for_review", "in_progress"]).describe(
      "ready_for_review locks the inspection for human review (all checklist items must be resolved). in_progress reopens it (inspector only).",
    ),
  })
  .strict();

export const ApproveInspectionInputSchema = z
  .object({
    approverName: z.string().trim().min(1).max(60).describe("Name of the human approving the report."),
    confirm: z.literal(true).describe("Must be true: approval is final."),
  })
  .strict();

/** A real calendar date, at most one day in the future (time zones). */
const InspectionDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.")
  .refine((v) => {
    const t = Date.parse(`${v}T00:00:00Z`);
    return Number.isFinite(t) && new Date(t).toISOString().startsWith(v) && t <= Date.now() + 86_400_000;
  }, "Not a valid inspection date.");
const OptionalDetail = (max: number) => z.string().max(max).nullable().optional();

export const SetReportDetailsInputSchema = z
  .object({
    inspectedOn: InspectionDateSchema.nullable().optional(),
    inspectorName: OptionalDetail(80),
    inspectorLicense: OptionalDetail(40),
    tenantNames: OptionalDetail(160),
    landlordName: OptionalDetail(80),
    clientName: OptionalDetail(80),
  })
  .strict();

/** Engine input: the server builds `baseline` from the chosen move-in itself; clients only send its id. */
export const SetBaselineInputSchema = z.object({ baseline: BaselineSchema.nullable() }).strict();
/** What the browser sends for setBaseline. The server swaps it for SetBaselineInputSchema. */
export const LinkBaselineRequestSchema = z.object({ baselineInspectionId: z.string().uuid().nullable() }).strict();

const LabelSchema = z.string().trim().min(2).max(60);

const CopyItemsFromSchema = RoomIdSchema.describe(
  "Id of an existing room whose checklist items to copy, when the inspector says 'same items as the bedroom' (e.g. 'bedroom').",
);

export const AddChecklistItemInputSchema = z
  .object({
    roomId: RoomIdSchema.optional().describe(
      "Room the inspector named. Must be the ACTIVE room; otherwise the call is rejected (select the room first).",
    ),
    label: LabelSchema.optional().describe("One new checklist item, in the inspector's words (e.g. 'Closet door', 'Ceiling fan')."),
    labels: z.array(LabelSchema).min(1).max(12).optional().describe("Several new items at once, each in the inspector's words."),
    copyItemsFrom: CopyItemsFromSchema.optional(),
  })
  .strict()
  .refine((v) => [v.label, v.labels, v.copyItemsFrom].filter((x) => x !== undefined).length === 1, {
    message: "Pass exactly one of label, labels or copyItemsFrom.",
  });

export const AddRoomInputSchema = z
  .object({
    name: z.string().trim().min(2).max(40).describe("The room's name, in the inspector's words (e.g. 'Laundry room', 'Balcony')."),
    items: z
      .array(LabelSchema)
      .max(12)
      .optional()
      .describe("Checklist items the inspector named for this room. Omit if they named none: it gets a single 'General condition' item."),
    copyItemsFrom: CopyItemsFromSchema.optional(),
  })
  .strict();

const CaptionSchema = z.string().trim().min(2).max(140);

export const AttachPhotoInputSchema = z
  .object({
    findingId: z.string().regex(/^fnd-\d{4}$/),
    photoId: PhotoIdSchema,
    caption: CaptionSchema.optional(),
    width: z.number().int().positive().max(10000).optional(),
    height: z.number().int().positive().max(10000).optional(),
  })
  .strict();

export const RemovePhotoInputSchema = z
  .object({ findingId: z.string().regex(/^fnd-\d{4}$/), photoId: PhotoIdSchema })
  .strict();

export const CaptionPhotoInputSchema = z
  .object({
    findingId: z.string().regex(/^fnd-\d{4}$/).describe("Finding id from inspection_get_state, e.g. 'fnd-0007'."),
    photoId: PhotoIdSchema.optional().describe("Which photo of that finding. Omit for its most recent photo."),
    caption: CaptionSchema.describe("The caption, in the inspector's words (e.g. 'Water stain under the sink')."),
  })
  .strict();

/** Agent-facing variant: Avery may only move an inspection TO ready_for_review. */
export const AgentSetInspectionStatusInputSchema = z
  .object({ status: z.literal("ready_for_review").describe("Mark the inspection ready for human review.") })
  .strict();
