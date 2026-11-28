"use client";

import { useState } from "react";
import { getProgress } from "@/domain/operations";
import type { Inspection, Property } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";

/** Overall progress + the human-controlled status transitions (ready for review / reopen). */
export function InspectionStatusBar({ property, inspection }: { property: Property; inspection: Inspection }) {
  const progress = getProgress(inspection, property);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const pct = Math.round((progress.resolved / progress.total) * 100);
  const locked = inspection.status === "ready_for_review";
  const approved = inspection.status === "approved";

  async function setStatus(status: "ready_for_review" | "in_progress") {
    const r = await inspectionService.setInspectionStatus({ status }, "inspector", "manual-ui");
    setMessage({ ok: r.ok, text: r.message });
    setConfirming(false);
  }

  return (
    <section
      className={`rounded-xl border p-4 shadow-panel ${approved ? "border-stamp bg-stamp-wash" : locked ? "border-ink bg-ink-wash" : "border-draft bg-sheet"}`}
      data-testid="status-bar"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-48 flex-1">
          <div className="mb-1 flex justify-between text-xs text-pencil">
            <span>
              Checklist progress: <strong data-testid="progress-count">{progress.resolved}/{progress.total}</strong> items resolved
            </span>
            <span>{pct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-md bg-draft-soft" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-ink transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {approved ? (
          <span className="rounded bg-stamp px-2 py-1 text-xs font-semibold text-white" data-testid="approved-badge">
            Approved{inspection.approval ? ` by ${inspection.approval.approvedBy}` : ""}. Final and locked.
          </span>
        ) : locked ? (
          <>
            <span className="rounded bg-ink px-2 py-1 text-xs font-semibold text-white" data-testid="locked-badge">
              Ready for review, locked
            </span>
            <button
              type="button"
              onClick={() => void setStatus("in_progress")}
              className="rounded border border-ink px-3 py-1.5 text-xs font-medium hover:bg-ink-wash"
              data-testid="reopen"
            >
              Reopen for editing
            </button>
          </>
        ) : confirming ? (
          <span className="flex items-center gap-2 text-xs">
            Lock this inspection for review?
            <button type="button" onClick={() => void setStatus("ready_for_review")} className="rounded bg-ink px-2 py-1 font-medium text-white" data-testid="confirm-ready">
              Yes, mark ready
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="rounded border border-draft px-2 py-1">
              Cancel
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={!progress.readyForReview}
            title={progress.readyForReview ? "" : `${progress.pendingItems.length} item(s) still pending`}
            className="rounded bg-ink px-3 py-1.5 text-xs font-medium text-white hover:bg-ink/90 disabled:cursor-not-allowed disabled:bg-draft"
            data-testid="mark-ready"
          >
            Mark ready for review
          </button>
        )}
      </div>
      {message ? (
        <p role="status" className={`mt-2 text-xs ${message.ok ? "text-stamp" : "text-redline"}`}>
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
