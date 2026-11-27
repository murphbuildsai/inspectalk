"use client";

import { pdf } from "@react-pdf/renderer";
import { createElement } from "react";
import type { InspectionReport } from "@/domain/report";
import { ReportPdf, reportFileName } from "./ReportPdf";

/**
 * Generate the report PDF in the browser and trigger a file download (no print dialog).
 * This module is imported lazily on click, so the PDF library isn't in the main bundle.
 */
export async function downloadReportPdf(report: InspectionReport): Promise<string> {
  const generatedAt = new Date().toLocaleString();
  const blob = await pdf(createElement(ReportPdf, { report, generatedAt }) as Parameters<typeof pdf>[0]).toBlob();
  const fileName = reportFileName(report);
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    // Give the browser a moment to start the download before releasing the blob.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return fileName;
}
