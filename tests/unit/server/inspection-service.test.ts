import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createInspection } from "@/domain/operations";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";
import { applyInspectionOperation, getOrCreateCurrentInspection } from "@/server/inspections/service";

/** MOCKED Supabase client (query builder + rpc). No network. Live behaviour is verified manually. */
const ID = "22222222-2222-4222-8222-222222222222";

function makeRow(version = 0) {
  const state = { ...createInspection(P, { actor: "inspector", now: "2026-11-27T10:00:00.000Z" }), id: ID, version };
  return { id: ID, version, status: state.status, state };
}

function fakeSupabase(opts: { row?: ReturnType<typeof makeRow> | null; rpcData?: unknown; rpcError?: unknown; insertError?: unknown } = {}) {
  type Row = { id: string; version: number; status: string; state: unknown };
  let row: Row | null = opts.row === undefined ? makeRow() : opts.row;
  const rpc = vi.fn(async (_fn: string, args: Record<string, unknown>) => {
    if (opts.rpcError) return { data: null, error: opts.rpcError };
    if (opts.rpcData !== undefined) return { data: opts.rpcData, error: null };
    row = { id: ID, version: (args.p_expected_version as number) + 1, status: String(args.p_status), state: args.p_state };
    return { data: [row], error: null };
  });
  const insert = vi.fn(async () => ({ error: opts.insertError ?? null }));
  const builder = {
    select: () => builder,
    eq: () => builder,
    in: () => builder,
    order: () => builder,
    limit: () => builder,
    maybeSingle: async () => ({ data: row, error: null }),
    insert,
  };
  const client = { from: vi.fn(() => builder), rpc } as unknown as SupabaseClient;
  return { client, rpc, insert };
}

describe("inspection service (server-authoritative)", () => {
  it("runs the engine and persists via apply_inspection_change with compare-and-swap", async () => {
    const { client, rpc } = fakeSupabase();
    const res = await applyInspectionOperation(client, ID, { op: "selectRoom", input: { roomId: "kitchen" }, actor: "avery", expectedVersion: 0 });
    expect(res).toMatchObject({ kind: "result", result: { ok: true } });
    expect(rpc).toHaveBeenCalledWith("apply_inspection_change", expect.objectContaining({ p_inspection_id: ID, p_expected_version: 0, p_status: "in_progress" }));
    const args = rpc.mock.calls[0]![1] as { p_state: { version: number }; p_events: { action: string }[] };
    expect(args.p_state.version).toBe(1);
    expect(args.p_events.map((e) => e.action)).toEqual(["room_selected"]);
  });

  it("returns a conflict (no write) when the client's version is stale", async () => {
    const { client, rpc } = fakeSupabase({ row: makeRow(4) });
    const res = await applyInspectionOperation(client, ID, { op: "selectRoom", input: { roomId: "kitchen" }, actor: "inspector", expectedVersion: 3 });
    expect(res).toMatchObject({ kind: "conflict", current: { version: 4 } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not write domain failures (invalid input)", async () => {
    const { client, rpc } = fakeSupabase();
    const res = await applyInspectionOperation(client, ID, { op: "recordFinding", input: { description: "x", severity: "catastrophic" }, actor: "avery", expectedVersion: 0 });
    expect(res).toMatchObject({ kind: "result", result: { ok: false } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports a conflict when the compare-and-swap loses a race", async () => {
    const { client } = fakeSupabase({ rpcData: [] });
    const res = await applyInspectionOperation(client, ID, { op: "selectRoom", input: { roomId: "kitchen" }, actor: "inspector", expectedVersion: 0 });
    expect(res.kind).toBe("conflict");
  });

  it("sanitizes persistence errors", async () => {
    const { client } = fakeSupabase({ rpcError: { message: "permission denied for table inspections" } });
    const res = await applyInspectionOperation(client, ID, { op: "selectRoom", input: { roomId: "kitchen" }, actor: "inspector", expectedVersion: 0 });
    expect(res).toEqual({ kind: "error", code: "PERSIST_FAILED", message: "The change could not be saved." });
  });

  it("returns NOT_FOUND for an inspection the user can't see (RLS)", async () => {
    const { client } = fakeSupabase({ row: null });
    const res = await applyInspectionOperation(client, ID, { op: "selectRoom", input: { roomId: "kitchen" }, actor: "inspector", expectedVersion: 0 });
    expect(res).toMatchObject({ kind: "error", code: "NOT_FOUND" });
  });

  it("creates a Westbrook inspection on first use", async () => {
    const { client, insert } = fakeSupabase({ row: null });
    const inspection = await getOrCreateCurrentInspection(client, "user-1");
    expect(inspection.propertyId).toBe("prop-westbrook");
    expect(inspection.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ owner_id: "user-1", version: 0, property_id: "prop-westbrook" }));
  });
});
