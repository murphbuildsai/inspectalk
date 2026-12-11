import { z } from "zod";
import { withAdditions } from "./additions";
import {
  addChecklistItem,
  addRoom,
  approveInspection,
  attachPhoto,
  captionPhoto,
  removePhoto,
  recordFinding,
  selectRoom,
  setChecklistStatus,
  setInspectionStatus,
  setBaseline,
  setReportDetails,
  updateFinding,
  voidFinding,
} from "./operations";
import { ActorSchema, InspectionSchema } from "./schemas";
import type { Actor, Inspection, OperationResult, Property } from "./types";

/**
 * Where inspection operations are executed. Both implementations run the SAME pure
 * engine (applyOperation → operations.ts):
 *  - LocalBackend: in the tab (unit tests, local mode).
 *  - HttpBackend (src/services/http-backend.ts): on the server, which persists with
 *    optimistic concurrency and is the source of truth in cloud mode.
 */

export const OPERATION_NAMES = [
  "selectRoom",
  "recordFinding",
  "setChecklistStatus",
  "updateFinding",
  "voidFinding",
  "setInspectionStatus",
  "approveInspection",
  "addChecklistItem",
  "addRoom",
  "attachPhoto",
  "removePhoto",
  "captionPhoto",
  "setReportDetails",
  "setBaseline",
] as const;
export type OperationName = (typeof OPERATION_NAMES)[number];

export const ApplyRequestSchema = z
  .object({
    op: z.enum(OPERATION_NAMES),
    input: z.unknown(),
    actor: ActorSchema,
    expectedVersion: z.number().int().nonnegative(),
  })
  .strict();
export type ApplyRequest = z.infer<typeof ApplyRequestSchema>;

export type ApplyResponse =
  | { kind: "result"; result: OperationResult<unknown> }
  | { kind: "conflict"; current: Inspection }
  | { kind: "error"; code: string; message: string };

export const ApplyResponseSchema: z.ZodType<ApplyResponse> = z.union([
  z.object({
    kind: z.literal("result"),
    result: z.union([
      z.object({ ok: z.literal(true), inspection: InspectionSchema, value: z.unknown(), message: z.string() }),
      z.object({ ok: z.literal(false), code: z.string(), message: z.string() }),
    ]),
  }),
  z.object({ kind: z.literal("conflict"), current: InspectionSchema }),
  z.object({ kind: z.literal("error"), code: z.string(), message: z.string() }),
]) as z.ZodType<ApplyResponse>;

export interface InspectionBackend {
  readonly mode: "local" | "cloud";
  apply(current: Inspection, request: ApplyRequest): Promise<ApplyResponse>;
}

/** Single dispatch into the pure engine. Used by LocalBackend AND the server route. */
export function applyOperation(
  inspection: Inspection,
  property: Property,
  request: Pick<ApplyRequest, "op" | "input" | "actor">,
  now: string,
): OperationResult<unknown> {
  const ctx = { actor: request.actor as Actor, now };
  // Rooms and items added during this inspection are part of its property from here on (D-052).
  property = withAdditions(property, inspection);
  switch (request.op) {
    case "selectRoom":
      return selectRoom(inspection, property, request.input, ctx);
    case "recordFinding":
      return recordFinding(inspection, property, request.input, ctx);
    case "setChecklistStatus":
      return setChecklistStatus(inspection, property, request.input, ctx);
    case "updateFinding":
      return updateFinding(inspection, property, request.input, ctx);
    case "voidFinding":
      return voidFinding(inspection, property, request.input, ctx);
    case "setInspectionStatus":
      return setInspectionStatus(inspection, property, request.input, ctx);
    case "approveInspection":
      return approveInspection(inspection, property, request.input, ctx);
    case "addChecklistItem":
      return addChecklistItem(inspection, property, request.input, ctx);
    case "addRoom":
      return addRoom(inspection, property, request.input, ctx);
    case "attachPhoto":
      return attachPhoto(inspection, property, request.input, ctx);
    case "removePhoto":
      return removePhoto(inspection, property, request.input, ctx);
    case "captionPhoto":
      return captionPhoto(inspection, property, request.input, ctx);
    case "setReportDetails":
      return setReportDetails(inspection, property, request.input, ctx);
    case "setBaseline":
      return setBaseline(inspection, property, request.input, ctx);
  }
}

export class LocalBackend implements InspectionBackend {
  readonly mode = "local" as const;
  constructor(
    private readonly property: Property,
    private readonly clock: () => string = () => new Date().toISOString(),
  ) {}

  async apply(current: Inspection, request: ApplyRequest): Promise<ApplyResponse> {
    if (request.expectedVersion !== current.version) return { kind: "conflict", current };
    return { kind: "result", result: applyOperation(current, this.property, request, this.clock()) };
  }
}
