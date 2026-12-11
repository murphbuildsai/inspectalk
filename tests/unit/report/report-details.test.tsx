// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { approveInspection, createInspection, setInspectionStatus, setReportDetails } from "@/domain/operations";
import { buildReport, formatInspectionDate } from "@/domain/report";
import { InspectionSchema } from "@/domain/schemas";
import type { Inspection, OperationContext } from "@/domain/types";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";
import { NewInspectionInputSchema } from "@/domain/templates";
import { ReportPdf } from "@/report-pdf/ReportPdf";
import { sampleHomeApproved, sampleMoveout } from "../../../scripts/report-sample-fixtures";

const { setReportDetailsMock } = vi.hoisted(() => ({ setReportDetailsMock: vi.fn() }));
vi.mock("@/services/inspection-service", () => ({ inspectionService: { setReportDetails: setReportDetailsMock } }));
import { ReportDetailsPanel } from "@/components/ReportDetailsPanel";

const T0 = "2026-12-11T15:00:00.000Z";
const ctx = (actor: OperationContext["actor"] = "inspector"): OperationContext => ({ actor, now: T0 });
const ok = (r: { ok: boolean }) => {
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r as unknown as { inspection: Inspection; value: { changed: boolean; fields: string[] } };
};
function textContent(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(textContent).join(" ");
  if (isValidElement<{ children?: ReactNode }>(node)) return textContent(node.props.children);
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
}
afterEach(() => {
  cleanup();
  setReportDetailsMock.mockReset();
});

describe("report details (D-079): engine", () => {
  it("sets only the given fields, trims them, audits field names (not values) and bumps the version", () => {
    const i = createInspection(P, ctx());
    const r = ok(setReportDetails(i, P, { tenantNames: "  Jordan   Lee ", inspectedOn: "2026-12-10" }, ctx()));
    expect(r.inspection.details).toMatchObject({ tenantNames: "Jordan Lee", inspectedOn: "2026-12-10", landlordName: null });
    expect(r.inspection.version).toBe(i.version + 1);
    const event = r.inspection.auditLog.at(-1)!;
    expect(event.action).toBe("report_details_updated");
    expect(event.summary).toBe("Report details updated: inspection date, tenants");
    expect(event.summary).not.toContain("Jordan");
  });

  it("clears a field with null or blank, and reports a no-op without writing", () => {
    let i = ok(setReportDetails(createInspection(P, ctx()), P, { clientName: "Taylor" }, ctx())).inspection;
    i = ok(setReportDetails(i, P, { clientName: "   " }, ctx())).inspection;
    expect(i.details.clientName).toBeNull();
    const same = ok(setReportDetails(i, P, { clientName: null }, ctx()));
    expect(same.value.changed).toBe(false);
    expect(same.inspection).toBe(i);
  });

  it("is inspector-only, rejects bad or future dates and unknown fields, and locks once approved", () => {
    const i = createInspection(P, ctx());
    expect(setReportDetails(i, P, { clientName: "X" }, ctx("avery"))).toMatchObject({ ok: false, code: "TRANSITION_NOT_ALLOWED" });
    for (const inspectedOn of ["2026-02-30", "11/12/2026", "2999-01-01"]) {
      expect(setReportDetails(i, P, { inspectedOn }, ctx())).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    }
    expect(setReportDetails(i, P, { nickname: "x" }, ctx())).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    let done = i;
    for (const room of P.rooms) for (const item of room.checklist) {
      done = { ...done, rooms: done.rooms.map((r) => r.roomId === room.id ? { ...r, checklist: r.checklist.map((c) => c.itemId === item.id ? { ...c, status: "satisfactory" as const } : c) } : r) };
    }
    done = ok(setInspectionStatus(done, P, { status: "ready_for_review" }, ctx())).inspection;
    // Still editable while ready for review (the signers are often filled in last).
    done = ok(setReportDetails(done, P, { landlordName: "Westbrook Property Co." }, ctx())).inspection;
    done = ok(approveInspection(done, P, { approverName: "Billy Murphy", confirm: true }, ctx())).inspection;
    expect(setReportDetails(done, P, { landlordName: "Someone else" }, ctx())).toMatchObject({ ok: false, code: "INSPECTION_LOCKED" });
  });

  it("loads inspections saved before report details existed", () => {
    const { details: _omit, ...old } = createInspection(P, ctx());
    expect(InspectionSchema.parse(old).details).toEqual({
      inspectedOn: null, inspectorName: null, inspectorLicense: null, tenantNames: null, landlordName: null, clientName: null,
    });
  });

  it("accepts details when creating an inspection, with the same rules", () => {
    const base = { templateId: "builtin-move-out", propertyName: "Maple Court", addressLabel: "1 Example St" };
    expect(NewInspectionInputSchema.safeParse({ ...base, details: { tenantNames: "Jordan Lee", inspectedOn: "2026-12-11" } }).success).toBe(true);
    expect(NewInspectionInputSchema.safeParse({ ...base, details: { inspectedOn: "not-a-date" } }).success).toBe(false);
  });
});

describe("report details (D-079): report and PDF", () => {
  it("falls back to the start date and picks parties by inspection type", () => {
    const rental = buildReport(createInspection(P, ctx()), P);
    expect(rental.details.inspectedOn).toBe("2026-12-11");
    expect(rental.details.kind).toBe("rental");
    expect(rental.details.parties.map((p) => p.role)).toEqual(["Landlord / manager", "Tenant(s)"]);
    const home = sampleHomeApproved();
    const report = buildReport(home.inspection, home.property);
    expect(report.details.kind).toBe("client");
    expect(report.details.parties).toEqual([{ role: "Client", name: "Taylor Morgan" }]);
    expect(formatInspectionDate("2026-12-11")).toBe("December 11, 2026");
  });

  it("puts the details on page 1 and a landlord + tenant signature section in a rental PDF", () => {
    const { inspection, property } = sampleMoveout();
    const text = textContent(ReportPdf({ report: buildReport(inspection, property), generatedAt: "x" }));
    for (const s of ["Inspection date", "December 11, 2026", "Billy Murphy", "Westbrook Property Co.", "Jordan Lee, Sam Rivera",
      "Signatures", "Landlord / manager", "Tenant(s)", "Printed name", "Signature", "Date",
      "I agree this report fairly represents the condition of the property.", "I do not agree, for these reasons:"]) {
      expect(text).toContain(s);
    }
    expect(text.indexOf("Signatures")).toBeLessThan(text.indexOf("Audit trail"));
  });

  it("uses inspector + client signatures for a home inspection PDF", () => {
    const { inspection, property } = sampleHomeApproved();
    const text = textContent(ReportPdf({ report: buildReport(inspection, property), generatedAt: "x" }));
    for (const s of ["Billy Murphy (License HI-00000 (sample))", "Client acknowledgement", "Taylor Morgan", "I have received this report."]) {
      expect(text).toContain(s);
    }
    expect(text).not.toContain("I do not agree");
  });
});

describe("report details (D-079): panel", () => {
  it("saves the rental fields through the engine service", async () => {
    setReportDetailsMock.mockResolvedValue({ ok: true, message: "Saved" });
    render(<ReportDetailsPanel inspection={createInspection(P, ctx())} />);
    expect(screen.queryByTestId("detail-clientName")).toBeNull();
    fireEvent.change(screen.getByTestId("detail-tenantNames"), { target: { value: "Jordan Lee" } });
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(() => expect(setReportDetailsMock).toHaveBeenCalled());
    expect(setReportDetailsMock.mock.calls[0]![0]).toMatchObject({ tenantNames: "Jordan Lee", landlordName: null });
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Saved.");
  });

  it("is read-only once the report is approved", () => {
    const { inspection } = sampleHomeApproved();
    render(<ReportDetailsPanel inspection={inspection} />);
    expect(screen.queryByRole("button", { name: "Save details" })).toBeNull();
    expect(screen.getByText("Taylor Morgan")).toBeTruthy();
  });
});
