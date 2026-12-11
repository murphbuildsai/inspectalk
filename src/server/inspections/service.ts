import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { applyOperation, type ApplyRequest, type ApplyResponse } from "@/domain/backend";
import { createInspection } from "@/domain/operations";
import { InspectionSchema, LinkBaselineRequestSchema } from "@/domain/schemas";
import { baselineSnapshot, type Baseline } from "@/domain/report";
import type { Inspection } from "@/domain/types";
import { propertyOf } from "@/domain/property";
import { BUILT_IN_TEMPLATES, buildProperty, buildTemplateRooms, findBuiltInTemplate, TEMPLATE_LIMIT, TemplateIdSchema, TemplateInputSchema, TemplateSchema, type InspectionTemplate, type TemplateInput } from "@/domain/templates";
import { WESTBROOK_RESIDENCE } from "@/domain/westbrook";

/**
 * Server-authoritative inspection persistence (D-024). Every call uses the caller's
 * user-scoped Supabase client, so row-level security limits access to their own rows.
 * Writes go through the apply_inspection_change() RPC: compare-and-swap on version +
 * append-only audit events, in one transaction.
 */

/** The demo property, used when no template is chosen (guests, and a member's first visit). */
const DEMO_PROPERTY = WESTBROOK_RESIDENCE;
// "Current" = the user's most recent inspection, in ANY status: a ready-for-review or approved
// inspection stays visible (locked, with its report) until the user starts a new one.

type Row = { id: string; version: number; status: string; state: unknown };

function toInspection(row: Row): Inspection {
  const inspection = InspectionSchema.parse(row.state);
  // The row is authoritative for identity and version.
  return { ...inspection, id: row.id, version: row.version };
}

export async function getOrCreateCurrentInspection(supabase: SupabaseClient, userId: string): Promise<Inspection> {
  const { data, error } = await supabase
    .from("inspections")
    .select("id, version, status, state")
    .eq("owner_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle<Row>();
  if (error) throw new Error("INSPECTION_LOAD_FAILED");
  if (data) return toInspection(data);
  return createNewInspection(supabase, userId);
}

/**
 * A new inspection. Without `from` it is the Westbrook demo. With a template (D-072) the inspector's
 * property and the template's rooms are copied onto the inspection; property_id stays null because the
 * property lives in the inspection itself.
 */
export async function createNewInspection(
  supabase: SupabaseClient,
  userId: string,
  from?: { template: InspectionTemplate; propertyName: string; addressLabel: string; details?: Partial<Record<keyof Inspection["details"], string | null>> },
): Promise<Inspection> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const property = from ? buildProperty(from.template, from, `prop-${id.slice(0, 8)}`) : DEMO_PROPERTY;
  const inspection: Inspection = {
    ...createInspection(
      property,
      { actor: "inspector", now },
      from ? { type: from.template.type, templateId: from.template.id, embedProperty: true, details: cleanDetails(from.details) } : {},
    ),
    id,
  };
  const { error } = await supabase.from("inspections").insert({
    id,
    owner_id: userId,
    property_id: from ? null : DEMO_PROPERTY.id,
    status: inspection.status,
    version: inspection.version,
    state: inspection,
  });
  if (error) throw new Error("INSPECTION_CREATE_FAILED");
  return inspection;
}

/** Trim and blank → null, so stored details match what setReportDetails would store (D-079). */
function cleanDetails(details: Partial<Record<keyof Inspection["details"], string | null>> | undefined): Partial<Inspection["details"]> {
  const out: Partial<Inspection["details"]> = {};
  for (const [key, value] of Object.entries(details ?? {}) as [keyof Inspection["details"], string | null][]) {
    out[key] = value == null ? null : value.replace(/\s+/g, " ").trim() || null;
  }
  return out;
}

async function loadInspection(supabase: SupabaseClient, id: string): Promise<Inspection | null> {
  const { data, error } = await supabase
    .from("inspections")
    .select("id, version, status, state")
    .eq("id", id)
    .maybeSingle<Row>();
  if (error) throw new Error("INSPECTION_LOAD_FAILED");
  return data ? toInspection(data) : null;
}

export async function applyInspectionOperation(
  supabase: SupabaseClient,
  inspectionId: string,
  rawRequest: ApplyRequest,
  now = new Date().toISOString(),
  options: { approverName?: string } = {},
): Promise<ApplyResponse> {
  let request = rawRequest;
  if (request.op === "approveInspection") {
    // Approval is human-only and the approver identity is server-authoritative (never client-asserted).
    if (request.actor !== "inspector") {
      return { kind: "result", result: { ok: false, code: "TRANSITION_NOT_ALLOWED", message: "Only a human can approve an inspection report." } };
    }
    if (!options.approverName) {
      return { kind: "error", code: "APPROVER_UNKNOWN", message: "Your account has no name or email to sign the approval with." };
    }
    const input = (request.input ?? {}) as Record<string, unknown>;
    request = { ...request, input: { ...input, approverName: options.approverName } };
  }
  if (request.op === "setBaseline") {
    // D-080: the browser only names a move-in; the server reads it (RLS: the caller's own inspections only)
    // and builds the frozen snapshot. Client-supplied baseline content is never used.
    const link = LinkBaselineRequestSchema.safeParse(request.input);
    if (!link.success) return { kind: "result", result: { ok: false, code: "INVALID_INPUT", message: "Choose a move-in inspection to compare with." } };
    let baseline: Baseline | null = null;
    if (link.data.baselineInspectionId) {
      const moveIn = await loadInspection(supabase, link.data.baselineInspectionId);
      if (!moveIn) return { kind: "result", result: { ok: false, code: "INVALID_INPUT", message: "That move-in inspection wasn't found." } };
      if (moveIn.type !== "move_in") return { kind: "result", result: { ok: false, code: "INVALID_INPUT", message: "Only a move-in inspection can be the comparison." } };
      baseline = baselineSnapshot(moveIn, propertyOf(moveIn), now);
    }
    request = { ...request, input: { baseline } };
  }
  const current = await loadInspection(supabase, inspectionId);
  if (!current) return { kind: "error", code: "NOT_FOUND", message: "Inspection not found." };
  if (current.version !== request.expectedVersion) return { kind: "conflict", current };

  const result = applyOperation(current, propertyOf(current), request, now);
  // Domain failures and no-op successes (e.g. re-selecting the active room, duplicates) write nothing.
  if (!result.ok || result.inspection === current) return { kind: "result", result };

  const next = result.inspection;
  const newEvents = next.auditLog.slice(current.auditLog.length);
  const { data, error } = await supabase.rpc("apply_inspection_change", {
    p_inspection_id: inspectionId,
    p_expected_version: current.version,
    p_state: next,
    p_status: next.status,
    p_events: newEvents,
  });
  if (error) return { kind: "error", code: "PERSIST_FAILED", message: "The change could not be saved." };
  if (!Array.isArray(data) || data.length === 0) {
    // Lost a race between our read and the compare-and-swap.
    const latest = await loadInspection(supabase, inspectionId);
    return latest ? { kind: "conflict", current: latest } : { kind: "error", code: "NOT_FOUND", message: "Inspection not found." };
  }
  return { kind: "result", result };
}

// ---------------------------------------------------------------------------
// Templates, the inspection list and the free-plan rule (D-072)
// ---------------------------------------------------------------------------

/** Built-in templates plus the caller's own (RLS limits the table to their rows). */
export async function listTemplates(supabase: SupabaseClient): Promise<{ builtIn: InspectionTemplate[]; mine: InspectionTemplate[] }> {
  const { data, error } = await supabase
    .from("inspection_templates")
    .select("id, name, type, description, rooms")
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error || !data) throw new Error("TEMPLATE_LOAD_FAILED");
  const mine = data.flatMap((row) => {
    const parsed = TemplateSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
  return { builtIn: [...BUILT_IN_TEMPLATES], mine };
}

export class TemplateServiceError extends Error {
  constructor(public readonly code: string, public readonly status: number) {
    super(code);
  }
}

const TEMPLATE_COLUMNS = "id, name, type, description, rooms";

function templateFields(input: TemplateInput) {
  const parsed = TemplateInputSchema.parse(input);
  return { name: parsed.name, description: parsed.description, type: "custom", rooms: buildTemplateRooms(parsed.rooms) };
}

function editableTemplateId(id: string) {
  if (id.startsWith("builtin-")) throw new TemplateServiceError("BUILTIN_TEMPLATE_READ_ONLY", 400);
  if (!TemplateIdSchema.safeParse(id).success) throw new TemplateServiceError("INVALID_TEMPLATE_ID", 400);
}

export async function createTemplate(supabase: SupabaseClient, userId: string, input: TemplateInput): Promise<InspectionTemplate> {
  const fields = templateFields(input);
  const { count, error: countError } = await supabase.from("inspection_templates")
    .select("id", { count: "exact", head: true }).eq("owner_id", userId);
  if (countError || count === null) throw new Error("TEMPLATE_LOAD_FAILED");
  if (count >= TEMPLATE_LIMIT) throw new TemplateServiceError("TEMPLATE_LIMIT", 403);
  const { data, error } = await supabase.from("inspection_templates")
    .insert({ ...fields, owner_id: userId, org_id: null }).select(TEMPLATE_COLUMNS).single();
  // Migration 0008 also enforces the cap for concurrent inserts.
  if (error?.message === "TEMPLATE_LIMIT") throw new TemplateServiceError("TEMPLATE_LIMIT", 403);
  if (error) throw new Error("TEMPLATE_CREATE_FAILED");
  return TemplateSchema.parse(data);
}

export async function updateTemplate(supabase: SupabaseClient, userId: string, id: string, input: TemplateInput): Promise<InspectionTemplate> {
  editableTemplateId(id);
  const { data, error } = await supabase.from("inspection_templates")
    .update({ ...templateFields(input), org_id: null, updated_at: new Date().toISOString() })
    .eq("id", id).eq("owner_id", userId).is("org_id", null).select(TEMPLATE_COLUMNS).maybeSingle();
  if (error) throw new Error("TEMPLATE_UPDATE_FAILED");
  if (!data) throw new TemplateServiceError("TEMPLATE_NOT_FOUND", 404);
  return TemplateSchema.parse(data);
}

export async function deleteTemplate(supabase: SupabaseClient, userId: string, id: string): Promise<void> {
  editableTemplateId(id);
  const { data, error } = await supabase.from("inspection_templates").delete()
    .eq("id", id).eq("owner_id", userId).is("org_id", null).select("id").maybeSingle();
  if (error) throw new Error("TEMPLATE_DELETE_FAILED");
  if (!data) throw new TemplateServiceError("TEMPLATE_NOT_FOUND", 404);
}

export async function findTemplate(supabase: SupabaseClient, id: string): Promise<InspectionTemplate | null> {
  const builtIn = findBuiltInTemplate(id);
  if (builtIn) return builtIn;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabase.from("inspection_templates").select("id, name, type, description, rooms").eq("id", id).maybeSingle();
  const parsed = TemplateSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export type InspectionListItem = {
  id: string;
  propertyName: string;
  addressLabel: string;
  type: Inspection["type"];
  status: Inspection["status"];
  updatedAt: string;
  isDemo: boolean;
};

/** The caller's inspections, newest first. Reads names from the stored state (the demo has none stored). */
export async function listInspections(supabase: SupabaseClient, userId: string): Promise<InspectionListItem[]> {
  const { data, error } = await supabase
    .from("inspections")
    .select("id, status, updated_at, property_id, state")
    .eq("owner_id", userId)
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error || !data) throw new Error("INSPECTION_LIST_FAILED");
  return data.flatMap((row) => {
    const parsed = InspectionSchema.safeParse(row.state);
    if (!parsed.success) return [];
    const property = propertyOf(parsed.data);
    return [{
      id: row.id as string,
      propertyName: property.name,
      addressLabel: property.addressLabel,
      type: parsed.data.type,
      status: row.status as Inspection["status"],
      updatedAt: row.updated_at as string,
      isDemo: property.isFictional,
    }];
  });
}

export async function openInspection(supabase: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("open_inspection", { p_inspection_id: id });
  return !error && data === true;
}

