import { describe, expect, it } from "vitest";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToBuffer, View } from "@react-pdf/renderer";
import { createInspection, recordFinding, selectRoom } from "@/domain/operations";
import { buildReport } from "@/domain/report";
import type { Inspection } from "@/domain/types";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";
import { ReportPdf, reportFileName } from "@/report-pdf/ReportPdf";
import { InspectionSchema } from "@/domain/schemas";
import { sampleHomeApproved, sampleMoveout } from "../../../scripts/report-sample-fixtures";

const ctx = { actor: "inspector" as const, now: "2026-11-27T12:00:00.000Z" };
const ok = (r: { ok: boolean }) => (r as unknown as { inspection: Inspection }).inspection;

function sample() {
  let i = createInspection(P, ctx);
  i = ok(selectRoom(i, P, { roomId: "kitchen" }, ctx));
  i = ok(recordFinding(i, P, { description: "Faucet is leaking", severity: "moderate", checklistItemId: "sink-faucet" }, ctx));
  return buildReport(i, P);
}

type PdfProps = {
  children?: ReactNode;
  fixed?: boolean;
  wrap?: boolean;
  minPresenceAhead?: number;
  render?: (props: { pageNumber: number; totalPages: number }) => ReactNode;
};
function elements(node: ReactNode): ReactElement<PdfProps>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<PdfProps>(node)) return [];
  return [node, ...elements(node.props.children)];
}
function textContent(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (isValidElement<PdfProps>(node)) return textContent(node.props.children);
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
}

type LayoutNode = {
  type: string;
  value?: string;
  box?: { top: number; left: number; width: number; height: number };
  props?: { fixed?: boolean; minPresenceAhead?: number };
  children?: LayoutNode[];
};
function layoutText(node: LayoutNode): string {
  return node.value ?? node.children?.map(layoutText).join("") ?? "";
}
function positionedNodes(node: LayoutNode, top = 0): { node: LayoutNode; top: number }[] {
  const y = top + (node.box?.top ?? 0);
  return [{ node, top: y }, ...(node.children?.flatMap((child) => positionedNodes(child, y)) ?? [])];
}

describe("ReportPdf", () => {
  it("renders a valid, non-trivial PDF from the report data", async () => {
    const buf = await renderToBuffer(<ReportPdf report={sample()} generatedAt="27/11/2026" />);
    const head = buf.subarray(0, 5).toString("latin1");
    const tail = buf.subarray(buf.length - 32).toString("latin1");
    expect(head).toBe("%PDF-");
    expect(tail).toContain("%%EOF");
    expect(buf.length).toBeGreaterThan(3000);
    // Document metadata is written uncompressed in the info dictionary.
    expect(buf.toString("latin1")).toContain("Move-out inspection report: Westbrook Residence");
  }, 30_000);

  it("names the file after property, type and revision", () => {
    expect(reportFileName(sample())).toMatch(/^westbrook-residence-move-out-report-v\d+\.pdf$/);
  });

  it.each([sampleMoveout, sampleHomeApproved])("shows the slim running header only on pages 2+ (%#)", (fixture) => {
    const { inspection, property } = fixture();
    const report = buildReport(inspection, property);
    const document = ReportPdf({ report, generatedAt: "11/12/2026" });
    const header = elements(document).find((node) => node.type === View && node.props.fixed && node.props.render);
    expect(header).toBeDefined();
    const render = header!.props.render!;
    expect(render({ pageNumber: 1, totalPages: 5 })).toBeNull();
    for (const pageNumber of [2, 5]) {
      const text = textContent(render({ pageNumber, totalPages: 5 }));
      expect(text).toContain(`Inspectalk · ${property.name}`);
      expect(text).toContain(`${report.inspection.type} report · v${inspection.version} · ${report.approval ? "APPROVED" : "DRAFT"}`);
      expect(text).not.toContain("INSPECTION REPORT");
    }
    const fixedText = elements(document).filter((node) => node.props.fixed).map(textContent).join("");
    expect(fixedText).not.toContain(report.title);
    expect(fixedText).not.toContain("INSPECTION REPORT");
    const footer = elements(document).filter((node) => node.props.fixed && node.props.render).at(-1)!;
    const footerTree = footer.props.render!({ pageNumber: 3, totalPages: 5 });
    const footerText = textContent(footerTree);
    expect(footerText).toContain("Generated 11/12/2026 · Prepared with Inspectalk (inspectalk.app)");
    expect(footerText).toContain("Page 3 of 5");
  });

  it.each([sampleMoveout, sampleHomeApproved])("preserves every report detail in the document tree (%#)", (fixture) => {
    const { inspection, property } = fixture();
    expect(() => InspectionSchema.parse(inspection)).not.toThrow();
    const report = buildReport(inspection, property);
    const document = ReportPdf({ report, generatedAt: "11/12/2026", photoData: {} });
    const text = textContent(document);
    for (const value of [report.title, property.addressLabel, report.disclaimer, ...report.summary]) expect(text).toContain(value);
    for (const room of report.rooms) {
      expect(text).toContain(room.name);
      for (const item of room.items) {
        expect(text).toContain(item.label);
        if (item.note) expect(text).toContain(item.note);
      }
      for (const f of room.findings) {
        expect(text).toContain(f.id);
        expect(text).toContain(f.description);
        if (f.itemLabel) expect(text).toContain(f.itemLabel);
        if (f.edited) expect(text).toContain(`${f.id} · corrected`);
        for (const photo of f.photos) expect(text).toContain(photo.caption);
        const row = elements(document).find((node) => node.key === f.id && node.type === View)!;
        expect(row.props.wrap).toBe(false);
      }
      const card = elements(document).find((node) => node.key === room.id && node.type === View)!;
      expect(card.props.wrap).not.toBe(false);
      expect(elements(card).some((node) => (node.props.minPresenceAhead ?? 0) >= 60)).toBe(true);
    }
    for (const f of report.removedFindings) {
      for (const value of [f.id, f.description, f.reason, f.roomName]) expect(text).toContain(value);
      expect(text).toContain(f.removedBy === "avery" ? "Avery at the inspector's request" : "the inspector");
    }
    for (const event of report.audit) expect(text).toContain(event.summary.replaceAll("→", "->"));
    expect(text).toContain("Photo unavailable");
    expect(text).toContain(report.approval ? "APPROVED" : "DRAFT");
    if (report.approval) {
      expect(text).toContain(report.approval.approvedBy);
      expect(text).toContain(new Date(report.approval.approvedAt).toLocaleString());
    }
  });

  it("builds representative schema-valid review samples", () => {
    const moveout = sampleMoveout();
    const home = sampleHomeApproved();
    expect(moveout.inspection.auditLog).toHaveLength(25);
    expect(moveout.inspection.status).toBe("ready_for_review");
    const report = buildReport(moveout.inspection, moveout.property);
    expect(report.rooms.flatMap((r) => r.findings)).toHaveLength(8);
    expect(Object.values(report.severityCounts).every((count) => count > 0)).toBe(true);
    expect(report.removedFindings).toHaveLength(1);
    expect(report.rooms.some((r) => r.added)).toBe(true);
    expect(report.rooms.flatMap((r) => r.findings).some((f) => f.edited)).toBe(true);
    expect(home.property.rooms).toHaveLength(11);
    expect(home.inspection.findings).toHaveLength(15);
    expect(home.inspection.approval?.approvedBy).toBe("Billy Murphy");
    expect(home.inspection.rooms.flatMap((r) => r.checklist).filter((i) => i.status === "not_inspected")).toHaveLength(2);
    for (const { inspection, property } of [moveout, home]) {
      const built = buildReport(inspection, property);
      expect(built.progress.resolved).toBe(built.progress.total);
      expect(built.rooms.flatMap((r) => r.findings).filter((f) => f.photos.length)).toHaveLength(2);
      for (const f of inspection.findings) {
        const room = built.rooms.find((r) => r.findings.some((entry) => entry.id === f.id));
        if (f.status === "active") expect(room).toBeDefined();
      }
    }
  });

  it.each([sampleMoveout, sampleHomeApproved])("keeps rendered page chrome visible and room headers with content (%#)", async (fixture) => {
    const { inspection, property } = fixture();
    const report = buildReport(inspection, property);
    let layout: LayoutNode | undefined;
    const document = ReportPdf({ report, generatedAt: "11/12/2026" });
    await renderToBuffer(cloneElement(document, { onRender: (result: unknown) => {
      layout = (result as { _INTERNAL__LAYOUT__DATA_: LayoutNode })._INTERNAL__LAYOUT__DATA_;
    } }));
    const pages = layout!.children!;
    expect(pages.length).toBeGreaterThan(1);
    for (const [index, page] of pages.entries()) {
      const fixed = page.children!.filter((node) => node.props?.fixed);
      const header = fixed[0]!;
      const footer = fixed[1]!;
      expect(layoutText(header)).toBe(index === 0 ? "" : `Inspectalk · ${property.name}${report.inspection.type} report · v${inspection.version} · ${report.approval ? "APPROVED" : "DRAFT"}`);
      expect(layoutText(footer)).toContain(`Generated 11/12/2026 · Prepared with Inspectalk (inspectalk.app)Page ${index + 1} of ${pages.length}`);
      expect(header.box!.height).toBeLessThanOrEqual(20);
      expect(footer.box!.top).toBeGreaterThan(780);
      expect(footer.box!.top + footer.box!.height).toBeLessThan(842);
      for (const { node, top } of positionedNodes(page)) {
        if (node.type === "TEXT") {
          expect(top).toBeGreaterThanOrEqual(0);
          expect(top + node.box!.height).toBeLessThan(842);
        }
        if (node.props?.minPresenceAhead === 60) {
          // A room heading must leave real space for its first checklist row above the footer inset.
          expect(top + node.box!.height).toBeLessThan(765);
        }
      }
    }
    const renderedText = layoutText(layout!);
    for (const room of report.rooms) {
      expect(renderedText).toContain(room.name);
      for (const finding of room.findings) expect(renderedText).toContain(finding.id);
    }
    for (const event of report.audit) expect(renderedText).toContain(event.summary.replaceAll("→", "->"));
    expect(renderedText.match(/INSPECTION REPORT/g)).toHaveLength(1);
  }, 30_000);

  it("renders a room larger than one page and keeps the final finding", async () => {
    const report = sample();
    const room = report.rooms.find((r) => r.findings.length)!;
    const finding = room.findings[0]!;
    room.findings = Array.from({ length: 36 }, (_, i) => ({ ...finding, id: `fnd-stress-${i}`, description: `Observation ${i + 1}: ${finding.description}` }));
    const document = ReportPdf({ report, generatedAt: "11/12/2026" });
    expect(textContent(document)).toContain("fnd-stress-35");
    const buffer = await renderToBuffer(document);
    expect(buffer.toString("latin1").match(/\/Type \/Page\b/g)!.length).toBeGreaterThan(2);
    expect(buffer.subarray(buffer.length - 32).toString("latin1")).toContain("%%EOF");
  }, 30_000);
});
