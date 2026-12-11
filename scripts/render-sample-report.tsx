// tsx compiles JSX with the classic runtime here, so React must be in scope.
import React from "react";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { renderToFile } from "@react-pdf/renderer";
import { buildReport } from "../src/domain/report";
import { ReportPdf } from "../src/report-pdf/ReportPdf";
import { SAMPLE_DATE, sampleHomeApproved, sampleMoveout } from "./report-sample-fixtures";

const outDir = process.argv[2];
if (!outDir) throw new Error("Usage: npx tsx scripts/render-sample-report.tsx <outDir>");
await mkdir(resolve(outDir), { recursive: true });
for (const [name, sample] of [
  ["sample-moveout.pdf", sampleMoveout()],
  ["sample-home-approved.pdf", sampleHomeApproved()],
] as const) {
  const report = buildReport(sample.inspection, sample.property);
  const path = resolve(outDir, name);
  await renderToFile(<ReportPdf report={report} generatedAt={SAMPLE_DATE} photoData={{}} />, path);
  console.log(`Rendered ${path}`);
}
