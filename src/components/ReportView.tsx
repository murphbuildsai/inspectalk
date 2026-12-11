"use client";

import { useState } from "react";
import { checklistLabel, INSPECTION_STATUS_LABEL, severityLabel } from "@/domain/labels";
import { buildReport, formatInspectionDate, type ReportFinding } from "@/domain/report";
import { ReportDetailsPanel } from "./ReportDetailsPanel";
import { ComparisonSection, MoveInComparisonPicker } from "./MoveInComparison";
import { usePhotoUrls } from "./FindingPhotos";
import type { Inspection, Property, Severity } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";

const SEVERITY_TONE: Record<Severity, string> = {
  major: "bg-redline text-white",
  moderate: "bg-redline-wash text-redline",
  minor: "bg-draft-soft text-graphite",
  cosmetic: "border border-draft text-pencil",
};

/** The inspection report: built only from recorded data; printable; human approval. */
export function ReportView({ property, inspection }: { property: Property; inspection: Inspection }) {
  const report = buildReport(inspection, property);
  const limitations = report.rooms.flatMap((room) => room.items
    .filter((item) => item.status === "not_inspected")
    .map((item) => `${room.name} — ${item.label}: ${item.note ?? ""}`));
  const [reviewed, setReviewed] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [justApproved, setJustApproved] = useState(false);
  const cloud = inspectionService.getState().mode === "cloud";
  const canApprove = inspection.status === "ready_for_review";
  const [pdfState, setPdfState] = useState<{ kind: "idle" | "busy" } | { kind: "error"; message: string }>({ kind: "idle" });

  async function downloadPdf() {
    setPdfState({ kind: "busy" });
    try {
      // Lazy: the PDF library loads only when someone actually downloads a report.
      const { downloadReportPdf } = await import("@/report-pdf/download");
      await downloadReportPdf(report);
      setPdfState({ kind: "idle" });
    } catch (error) {
      console.error("PDF generation failed", error);
      setPdfState({ kind: "error", message: "Couldn't create the PDF. Try again, or use Print and choose Save as PDF." });
    }
  }

  async function approve() {
    // In cloud mode the server signs with your account name; the typed name is only used locally.
    const r = await inspectionService.approveInspection({ approverName: cloud ? "account" : name.trim(), confirm: true });
    setMessage({ ok: r.ok, text: r.message });
    if (r.ok) setJustApproved(true);
  }

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-pencil">
          {report.isDraft ? "Draft. It becomes final when a person approves it." : "Approved and final."}
        </p>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => window.print()} className="tap text-sm text-pencil underline hover:text-graphite" data-testid="print-report">
            Print
          </button>
          <button
            type="button"
            onClick={() => void downloadPdf()}
            disabled={pdfState.kind === "busy"}
            className="tap rounded-md border border-graphite px-3 py-1.5 text-sm font-semibold hover:bg-sheet disabled:opacity-50"
            data-testid="download-pdf"
          >
            {pdfState.kind === "busy" ? "Preparing PDF…" : "Download PDF"}
          </button>
        </div>
      </div>
      {pdfState.kind === "error" ? (
        <p role="alert" className="no-print text-sm text-redline">
          {pdfState.message}
        </p>
      ) : null}

      <ReportDetailsPanel inspection={inspection} />
      {cloud && (inspection.type === "move_out" || inspection.type === "annual") ? (
        <MoveInComparisonPicker inspection={inspection} propertyName={report.property.name} />
      ) : null}

      <article id="report-sheet" className="relative rounded-xl border border-draft bg-sheet p-6 shadow-panel sm:p-8" data-testid="report-sheet">
        {report.approval ? (
          <div
            className={`pointer-events-none mb-4 ml-auto w-fit rotate-[-9deg] rounded-md border-4 border-stamp px-4 py-2 text-center text-stamp sm:absolute sm:right-6 sm:top-6 sm:mb-0 ${justApproved ? "stamp-in" : ""}`}
            data-testid="approval-stamp"
          >
            <p className="font-drafted text-xl font-black leading-none">Approved</p>
            <p className="mt-1 text-[11px] font-semibold">{report.approval.approvedBy}</p>
            <p className="text-[10px]">{new Date(report.approval.approvedAt).toLocaleString()}</p>
          </div>
        ) : (
          <p className="mb-4 ml-auto w-fit rotate-[-9deg] rounded-md border-2 border-dashed border-pencil px-3 py-1 font-drafted text-lg font-bold text-pencil sm:absolute sm:right-6 sm:top-6 sm:mb-0">
            Draft
          </p>
        )}

        <header className="border-b-2 border-graphite pb-4 sm:max-w-[70%]">
          <h2 className="font-drafted text-2xl font-bold leading-tight">{report.title}</h2>
          <p className="mt-1 text-sm text-pencil">{report.property.addressLabel}</p>
          <p className="mt-1 text-sm" data-testid="report-cover-details">
            Inspected {formatInspectionDate(report.details.inspectedOn)}
            {report.details.inspectorName ? ` by ${report.details.inspectorName}` : ""}
            {report.details.inspectorLicense ? ` (license ${report.details.inspectorLicense})` : ""}
            {report.details.parties.filter((p) => p.name).map((p) => ` · ${p.role}: ${p.name}`).join("")}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-[11px] text-pencil">Status</dt>
              <dd className="font-semibold">{INSPECTION_STATUS_LABEL[report.inspection.status]}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-pencil">Checklist</dt>
              <dd className="font-semibold">
                {report.progress.resolved}/{report.progress.total} resolved
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-pencil">Findings</dt>
              <dd className="font-semibold">{Object.values(report.severityCounts).reduce((a, b) => a + b, 0)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-pencil">Revision</dt>
              <dd className="font-semibold">v{report.inspection.version}</dd>
            </div>
          </dl>
        </header>

        <section className="mt-5">
          <h3 className="font-drafted mb-2 text-lg font-semibold">Summary</h3>
          <div className="max-w-[72ch] space-y-1 text-[15px] leading-relaxed" data-testid="report-summary">
            {report.summary.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </section>

        {report.rooms.map((room) => (
          <section key={room.id} className="mt-6 break-inside-avoid">
            <h3 className="font-drafted flex items-baseline gap-2 border-b border-draft pb-1 text-lg font-semibold">
              {room.name}
              <span className="text-xs font-normal text-pencil">
                {room.added ? "Added during inspection · " : ""}
                {room.complete ? "Complete" : "Incomplete"}
              </span>
            </h3>
            <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {room.items.map((item) => (
                <li key={item.label} className="flex justify-between gap-2">
                  <span>
                    {item.label}
                    {item.added && !room.added ? <span className="ml-1.5 text-[11px] text-pencil">added</span> : null}
                  </span>
                  <span
                    className={
                      item.status === "satisfactory" ? "text-stamp" : item.status === "attention" ? "font-semibold text-redline" : "text-pencil"
                    }
                  >
                    {checklistLabel(item.status)}
                    {item.status === "not_inspected" && item.note ? ` — ${item.note}` : null}
                  </span>
                </li>
              ))}
            </ul>
            {room.findings.length ? (
              <ul className="mt-3 space-y-1.5">
                {room.findings.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-baseline gap-2 text-sm">
                    <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${SEVERITY_TONE[f.severity]}`}>{severityLabel(f.severity)}</span>
                    <span className="font-medium">{f.description}</span>
                    {f.sinceMoveIn ? (
                      <span className={`rounded px-1.5 py-0.5 text-[11px] ${f.sinceMoveIn === "new" ? "bg-redline/10 font-semibold text-redline" : "bg-draft-soft text-pencil"}`}>
                        {f.sinceMoveIn === "new" ? "New since move-in" : "Noted at move-in"}
                      </span>
                    ) : null}
                    <span className="text-xs text-pencil">
                      {f.itemLabel ? `${f.itemLabel}, ` : ""}
                      {f.id}
                      {f.edited ? ", corrected" : ""}
                    </span>
                    {f.photos.length ? <ReportPhotos photos={f.photos} /> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}

        {report.comparison ? <ComparisonSection comparison={report.comparison} /> : null}

        {limitations.length ? (
          <section className="mt-6" aria-label="Limitations">
            <h3 className="font-drafted mb-1 text-base font-semibold">Limitations</h3>
            <ul className="list-inside list-disc space-y-1 text-sm text-pencil">
              {limitations.map((limitation, index) => <li key={index}>{limitation}</li>)}
            </ul>
          </section>
        ) : null}

        {report.removedFindings.length ? (
          <section className="mt-6">
            <h3 className="font-drafted mb-1 text-base font-semibold">Removed findings</h3>
            <ul className="space-y-1 text-sm text-pencil">
              {report.removedFindings.map((f) => (
                <li key={f.id}>
                  <span className="line-through">{f.description}</span> ({f.roomName}, {f.id}): removed by{" "}
                  {f.removedBy === "avery" ? "Avery at the inspector's request" : "the inspector"}: “{f.reason}”
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="mt-6">
          <h3 className="font-drafted mb-1 text-base font-semibold">Audit trail</h3>
          <ol className="max-h-56 space-y-0.5 overflow-y-auto text-xs text-pencil print:max-h-none print:overflow-visible">
            {report.audit.map((e, i) => (
              <li key={`${e.at}-${i}`}>
                <time className="tabular-nums">{new Date(e.at).toLocaleString()}</time> {e.actor === "avery" ? "Avery" : "Inspector"}: {e.summary}
              </li>
            ))}
          </ol>
        </section>

        <p className="mt-6 border-t border-draft pt-3 text-xs leading-relaxed text-pencil">{report.disclaimer}</p>
      </article>

      {report.approval ? null : (
        <section className="no-print rounded-xl border border-draft bg-sheet shadow-panel p-4" data-testid="approval-panel">
          <h3 className="font-drafted text-base font-semibold">Approve this report</h3>
          {canApprove ? (
            <div className="mt-2 space-y-2 text-sm">
              <label className="flex items-start gap-2">
                <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} className="mt-1" data-testid="approve-reviewed" />
                I've reviewed every finding and checklist result. Approval is final and locks the inspection permanently.
              </label>
              {cloud ? null : (
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  maxLength={60}
                  aria-label="Approver name"
                  className="w-56 rounded-md border border-draft px-2 py-1"
                  data-testid="approver-name"
                />
              )}
              <button
                type="button"
                disabled={!reviewed || (!cloud && !name.trim())}
                onClick={() => void approve()}
                className="tap block rounded-md bg-stamp px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                data-testid="approve-report"
              >
                Approve report
              </button>
            </div>
          ) : (
            <p className="mt-1 text-sm text-pencil">Mark the inspection ready for review first. Approval is always done by a person, never by Avery.</p>
          )}
          {message ? (
            <p role="status" className={`mt-2 text-sm ${message.ok ? "text-stamp" : "text-redline"}`}>
              {message.text}
            </p>
          ) : null}
        </section>
      )}
    </div>
  );
}

/** Photo evidence under a finding in the report (D-058). Private photos via short-lived links. */
function ReportPhotos({ photos }: { photos: ReportFinding["photos"] }) {
  const urls = usePhotoUrls(photos.map((p) => p.path));
  return (
    <ul className="mt-1 flex w-full flex-wrap gap-3" data-testid="report-photos">
      {photos.map((p) => (
        <li key={p.id} className="w-36 break-inside-avoid">
          {urls[p.path] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={urls[p.path]!} alt={p.caption} className="h-24 w-36 rounded border border-draft object-cover" />
          ) : (
            <span className="grid h-24 w-36 place-items-center rounded border border-dashed border-draft text-[11px] text-pencil">
              {p.path in urls ? "Photo unavailable" : "Loading…"}
            </span>
          )}
          <p className="mt-0.5 text-[11px] text-pencil">{p.caption}</p>
        </li>
      ))}
    </ul>
  );
}
