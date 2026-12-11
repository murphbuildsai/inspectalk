import { isValidElement, type ReactNode } from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { createInspection, selectRoom, setChecklistStatus } from "@/domain/operations";
import { buildReport } from "@/domain/report";
import { buildProperty, findBuiltInTemplate } from "@/domain/templates";
import { ReportPdf } from "@/report-pdf/ReportPdf";

const ctx = { actor: "inspector" as const, now: "2026-12-10T12:00:00.000Z" };
function reportWithNote(note?: string) {
  const template = findBuiltInTemplate("builtin-home")!;
  const property = buildProperty(template, { propertyName: "Example test house", addressLabel: "123 Example Lane, Test City" }, "prop-test");
  let inspection = createInspection(property, ctx, { embedProperty: true, type: template.type });
  if (note) {
    const selected = selectRoom(inspection, property, { roomId: "attic-insulation" }, ctx);
    if (!selected.ok) throw new Error(selected.message);
    const limited = setChecklistStatus(selected.inspection, property, { checklistItemId: "insulation", status: "not_inspected", note }, ctx);
    if (!limited.ok) throw new Error(limited.message);
    inspection = limited.inspection;
  }
  return buildReport(inspection, property);
}
function textContent(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textContent(node.props.children);
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
}

describe("PDF limitations", () => {
  it("includes readable status, reason, limitations and real property details", async () => {
    const note = "Attic viewed from the hatch only";
    const report = reportWithNote(note);
    const document = ReportPdf({ report, generatedAt: "10/12/2026" });
    const text = textContent(document);
    // The reason is on its own line beneath the readable checklist status.
    expect(text).toContain(`Not inspected${note}`);
    expect(text).toContain(`Limitations• Attic & insulation — Insulation: ${note}`);
    expect(text).toContain("Example test house");
    expect(text).toContain("123 Example Lane, Test City");
    expect(text).not.toMatch(/fictional demo property/i);
    // The audit trail intentionally preserves the engine's original enum wording.
    expect(text.split("Audit trail")[0]).not.toContain("not_inspected");
    const buffer = await renderToBuffer(document);
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    expect(buffer.length).toBeGreaterThan(3000);
  }, 30_000);

  it("omits the limitations section when no items were skipped", () => {
    expect(textContent(ReportPdf({ report: reportWithNote(), generatedAt: "10/12/2026" }))).not.toContain("Limitations");
  });
});
