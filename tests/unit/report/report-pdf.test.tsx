import { describe, expect, it } from "vitest";
import { renderToBuffer } from "@react-pdf/renderer";
import { createInspection, recordFinding, selectRoom } from "@/domain/operations";
import { buildReport } from "@/domain/report";
import type { Inspection } from "@/domain/types";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";
import { ReportPdf, reportFileName } from "@/report-pdf/ReportPdf";

const ctx = { actor: "inspector" as const, now: "2026-11-27T12:00:00.000Z" };
const ok = (r: { ok: boolean }) => (r as unknown as { inspection: Inspection }).inspection;

function sample() {
  let i = createInspection(P, ctx);
  i = ok(selectRoom(i, P, { roomId: "kitchen" }, ctx));
  i = ok(recordFinding(i, P, { description: "Faucet is leaking", severity: "moderate", checklistItemId: "sink-faucet" }, ctx));
  return buildReport(i, P);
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
});
