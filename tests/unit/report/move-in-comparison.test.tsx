// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { approveInspection, createInspection, setBaseline } from "@/domain/operations";
import { baselineSnapshot, buildReport } from "@/domain/report";
import { InspectionSchema } from "@/domain/schemas";
import type { Inspection, OperationContext } from "@/domain/types";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";
import { ReportPdf } from "@/report-pdf/ReportPdf";
import { sampleMoveIn, sampleMoveout } from "../../../scripts/report-sample-fixtures";

vi.mock("server-only", () => ({}));
const { setBaselineMock } = vi.hoisted(() => ({ setBaselineMock: vi.fn() }));
vi.mock("@/services/inspection-service", () => ({ inspectionService: { setBaseline: setBaselineMock } }));
import { applyInspectionOperation } from "@/server/inspections/service";
import { MoveInComparisonPicker } from "@/components/MoveInComparison";

const T0 = "2026-12-11T15:00:00.000Z";
const ctx = (actor: OperationContext["actor"] = "inspector"): OperationContext => ({ actor, now: T0 });
const moveOut = () => createInspection(P, ctx(), { type: "move_out" });
const snap = () => baselineSnapshot(sampleMoveIn(), P, T0);
function textContent(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(textContent).join(" ");
  if (isValidElement<{ children?: ReactNode }>(node)) return textContent(node.props.children);
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
}
afterEach(() => {
  cleanup();
  setBaselineMock.mockReset();
  vi.unstubAllGlobals();
});

describe("move-in comparison (D-080): snapshot and engine", () => {
  it("freezes the move-in's item statuses, notes and active findings", () => {
    const b = snap();
    expect(b).toMatchObject({ inspectionId: "insp-sample-move-in", inspectedOn: "2025-12-01", approvedBy: "Billy Murphy", status: "approved" });
    const walls = b.items.find((i) => i.roomId === "living-room" && i.itemId === "walls")!;
    expect(walls.status).toBe("attention");
    expect(walls.findings.map((f) => f.description)).toEqual(["Light scuffs on the wall beside the entry"]);
  });

  it("links and removes a baseline with audited events", () => {
    const linked = setBaseline(moveOut(), P, { baseline: snap() }, ctx());
    expect(linked).toMatchObject({ ok: true, value: { linked: true, changed: true } });
    const i = (linked as { inspection: Inspection }).inspection;
    expect(i.auditLog.at(-1)).toMatchObject({ action: "baseline_linked" });
    const removed = setBaseline(i, P, { baseline: null }, ctx()) as { ok: true; inspection: Inspection };
    expect(removed.inspection.baseline).toBeNull();
    expect(removed.inspection.auditLog.at(-1)?.action).toBe("baseline_removed");
    expect(setBaseline(removed.inspection, P, { baseline: null }, ctx())).toMatchObject({ ok: true, value: { changed: false } });
  });

  it("is inspector-only, move-out/annual only, never itself, and locked after approval", () => {
    expect(setBaseline(moveOut(), P, { baseline: snap() }, ctx("avery"))).toMatchObject({ ok: false, code: "TRANSITION_NOT_ALLOWED" });
    expect(setBaseline(createInspection(P, ctx(), { type: "move_in" }), P, { baseline: snap() }, ctx())).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    const self = moveOut();
    expect(setBaseline(self, P, { baseline: { ...snap(), inspectionId: self.id } }, ctx())).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    const approved = { ...moveOut(), status: "approved" as const, approval: { approvedBy: "B", approvedAt: T0 } };
    expect(setBaseline(approved, P, { baseline: snap() }, ctx())).toMatchObject({ ok: false, code: "INSPECTION_LOCKED" });
    expect(approveInspection).toBeDefined();
  });

  it("loads inspections saved before comparisons existed", () => {
    const { baseline: _omit, ...old } = moveOut();
    expect(InspectionSchema.parse(old).baseline).toBeNull();
  });
});

describe("move-in comparison (D-080): report and PDF", () => {
  it("classifies each item and tags findings as new or already noted", () => {
    const { inspection, property } = sampleMoveout();
    const report = buildReport(inspection, property);
    const cmp = report.comparison!;
    const change = (room: string, label: string) => cmp.rooms.find((r) => r.name === room)!.items.find((i) => i.label === label)!.change;
    expect(change("Living room", "Walls & paint")).toBe("still_noted");
    expect(change("Living room", "Outlets & lighting")).toBe("new_issue");
    expect(change("Kitchen", "Countertops")).toBe("improved");
    expect(change("Kitchen", "Appliances")).toBe("not_compared");
    expect(change("Laundry room", "Washer connections")).toBe("not_in_move_in");
    expect(change("Bedroom", "Closet & doors")).toBe("no_change");
    const finding = (id: string) => report.rooms.flatMap((r) => r.findings).find((f) => f.id === id)!;
    expect(finding("fnd-0001").sinceMoveIn).toBe("noted");
    expect(finding("fnd-0006").sinceMoveIn).toBe("new");
    expect(finding("fnd-0008").sinceMoveIn).toBeNull();
    expect(report.summary.join(" ")).toContain("Compared with the move-in inspection of December 1, 2025 (approved by Billy Murphy)");
  });

  it("has no comparison without a baseline", () => {
    expect(buildReport(moveOut(), P).comparison).toBeNull();
  });

  it("prints the comparison section and finding tags in the PDF", () => {
    const { inspection, property } = sampleMoveout();
    const text = textContent(ReportPdf({ report: buildReport(inspection, property), generatedAt: "x" }));
    for (const s of ["Move-in comparison", "Move-in results are a copy", "New since move-in", "Noted at move-in", "Improved", "Not in move-in"]) {
      expect(text).toContain(s);
    }
  });
});

describe("move-in comparison (D-080): server builds the snapshot itself", () => {
  const OUT = "11111111-1111-4111-8111-111111111111";
  const IN = "33333333-3333-4333-8333-333333333333";
  function fake(rows: Record<string, Inspection>) {
    let id = "";
    const builder = {
      select: () => builder,
      eq: (_col: string, value: string) => { id = value; return builder; },
      maybeSingle: async () => {
        const row = rows[id];
        return { data: row ? { id, version: row.version, status: row.status, state: row } : null, error: null };
      },
    };
    const rpc = vi.fn(async (_fn: string, args: { p_state: Inspection; p_expected_version: number }) => ({ data: [{ ...args.p_state }], error: null }));
    return { client: { from: () => builder, rpc } as unknown as SupabaseClient, rpc };
  }

  it("ignores any baseline content from the browser and copies the member's own move-in", async () => {
    const out = { ...moveOut(), id: OUT };
    const moveIn = { ...sampleMoveIn(), id: IN };
    const { client, rpc } = fake({ [OUT]: out, [IN]: moveIn });
    const forged = { ...snap(), approvedBy: "Forged" };
    const res = await applyInspectionOperation(client, OUT, { op: "setBaseline", input: { baselineInspectionId: IN, baseline: forged }, actor: "inspector", expectedVersion: out.version }, T0);
    // Extra fields are rejected, so a forged snapshot can't ride along.
    expect(res).toMatchObject({ kind: "result", result: { ok: false, code: "INVALID_INPUT" } });
    const ok = await applyInspectionOperation(client, OUT, { op: "setBaseline", input: { baselineInspectionId: IN }, actor: "inspector", expectedVersion: out.version }, T0);
    expect(ok).toMatchObject({ kind: "result", result: { ok: true } });
    const saved = (rpc.mock.calls.at(-1)![1] as { p_state: Inspection }).p_state;
    expect(saved.baseline).toMatchObject({ inspectionId: IN, approvedBy: "Billy Murphy", linkedAt: T0 });
  });

  it("refuses a missing (or someone else's) inspection and a non-move-in", async () => {
    const out = { ...moveOut(), id: OUT };
    const { client, rpc } = fake({ [OUT]: out, [IN]: { ...moveOut(), id: IN } });
    const missing = await applyInspectionOperation(client, OUT, { op: "setBaseline", input: { baselineInspectionId: "44444444-4444-4444-8444-444444444444" }, actor: "inspector", expectedVersion: out.version }, T0);
    expect(missing).toMatchObject({ kind: "result", result: { ok: false, message: "That move-in inspection wasn't found." } });
    const wrongType = await applyInspectionOperation(client, OUT, { op: "setBaseline", input: { baselineInspectionId: IN }, actor: "inspector", expectedVersion: out.version }, T0);
    expect(wrongType).toMatchObject({ kind: "result", result: { ok: false, message: "Only a move-in inspection can be the comparison." } });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("move-in comparison (D-080): picker", () => {
  it("lists only the member's real move-ins, same property first, and links the chosen one", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ inspections: [
      { id: "a", propertyName: "Other Place", addressLabel: "2 St", type: "move_in", status: "approved", updatedAt: T0, isDemo: false },
      { id: "b", propertyName: "Westbrook Residence", addressLabel: "1 St", type: "move_in", status: "approved", updatedAt: T0, isDemo: false },
      { id: "c", propertyName: "Westbrook Residence", addressLabel: "1 St", type: "move_out", status: "in_progress", updatedAt: T0, isDemo: false },
      { id: "d", propertyName: "Westbrook Residence", addressLabel: "demo", type: "move_in", status: "approved", updatedAt: T0, isDemo: true },
    ] })));
    setBaselineMock.mockResolvedValue({ ok: true, message: "Now comparing." });
    render(<MoveInComparisonPicker inspection={moveOut()} propertyName="Westbrook Residence" />);
    const select = await screen.findByTestId("move-in-select") as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(["b", "a"]);
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    await waitFor(() => expect(setBaselineMock).toHaveBeenCalledWith({ baselineInspectionId: "b" }));
  });
});
