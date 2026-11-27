"use client";

import { pdf } from "@react-pdf/renderer";
import { createElement } from "react";
import type { InspectionReport } from "@/domain/report";
import { photoUrls } from "@/services/photos";
import { ReportPdf, reportFileName } from "./ReportPdf";

/**
 * Generate the report PDF in the browser and trigger a file download (no print dialog).
 * This module is imported lazily on click, so the PDF library isn't in the main bundle.
 */
export async function downloadReportPdf(report: InspectionReport): Promise<string> {
  const generatedAt = new Date().toLocaleString();
  const photoData = await loadPhotoData(report);
  const blob = await pdf(createElement(ReportPdf, { report, generatedAt, photoData }) as Parameters<typeof pdf>[0]).toBlob();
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

/** Private photos → data URLs for the PDF. A photo that can't be fetched (e.g. expired) is left out. */
async function loadPhotoData(report: InspectionReport): Promise<Record<string, string | null>> {
  const paths = report.rooms.flatMap((r) => r.findings).flatMap((f) => f.photos.map((p) => p.path));
  if (paths.length === 0) return {};
  const urls = await photoUrls(paths);
  const out: Record<string, string | null> = {};
  await Promise.all(
    paths.map(async (path) => {
      const url = urls[path];
      if (!url) return void (out[path] = null);
      try {
        const blob = await (await fetch(url)).blob();
        out[path] = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
      } catch {
        out[path] = null;
      }
    }),
  );
  return out;
}
