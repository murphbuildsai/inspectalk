import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { applyOperation, type ApplyRequest, type ApplyResponse } from "@/domain/backend";
import { createInspection } from "@/domain/operations";
import { InspectionSchema } from "@/domain/schemas";
import type { Inspection } from "@/domain/types";
import { WESTBROOK_RESIDENCE } from "@/domain/westbrook";

/**
 * Server-authoritative inspection persistence (D-024). Every call uses the caller's
 * user-scoped Supabase client, so row-level security limits access to their own rows.
 * Writes go through the apply_inspection_change() RPC: compare-and-swap on version +
 * append-only audit events, in one transaction.
 */

const PROPERTY = WESTBROOK_RESIDENCE;
// "Current" = not yet approved. A ready-for-review inspection stays current (shown locked) until approved.
const OPEN_STATUSES = ["not_started", "in_progress", "ready_for_review"];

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
    .in("status", OPEN_STATUSES)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle<Row>();
  if (error) throw new Error("INSPECTION_LOAD_FAILED");
  if (data) return toInspection(data);
  return createNewInspection(supabase, userId);
}

export async function createNewInspection(supabase: SupabaseClient, userId: string): Promise<Inspection> {
  const id = randomUUID();
  const inspection: Inspection = {
    ...createInspection(PROPERTY, { actor: "inspector", now: new Date().toISOString() }),
    id,
  };
  const { error } = await supabase.from("inspections").insert({
    id,
    owner_id: userId,
    property_id: PROPERTY.id,
    status: inspection.status,
    version: inspection.version,
    state: inspection,
  });
  if (error) throw new Error("INSPECTION_CREATE_FAILED");
  return inspection;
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
  request: ApplyRequest,
  now = new Date().toISOString(),
): Promise<ApplyResponse> {
  const current = await loadInspection(supabase, inspectionId);
  if (!current) return { kind: "error", code: "NOT_FOUND", message: "Inspection not found." };
  if (current.version !== request.expectedVersion) return { kind: "conflict", current };

  const result = applyOperation(current, PROPERTY, request, now);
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
