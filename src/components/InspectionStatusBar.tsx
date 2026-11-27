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

  async function setStatus(status: "ready_for_review" | "in_progress") {
    const r = await inspectionService.setInspectionStatus({ status }, "inspector", "manual-ui");
    setMessage({ ok: r.ok, text: r.message });
    setConfirming(false);
  }

  return (
    <section
      className={`rounded-lg border p-4 ${locked ? "border-violet-300 bg-violet-50" : "border-gray-200 bg-white"}`}
      data-testid="status-bar"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-48 flex-1">
          <div className="mb-1 flex justify-between text-xs text-gray-600">
            <span>
              Checklist progress: <strong data-testid="progress-count">{progress.resolved}/{progress.total}</strong> items resolved
            </span>
            <span>{pct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded bg-gray-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-teal-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {locked ? (
          <>
            <span className="rounded bg-violet-200 px-2 py-1 text-xs font-medium text-violet-900" data-testid="locked-badge">
              Ready for review · locked
            </span>
            <button
              type="button"
              onClick={() => void setStatus("in_progress")}
              className="rounded border border-violet-300 px-3 py-1.5 text-xs font-medium hover:bg-violet-100"
              data-testid="reopen"
            >
              Reopen for editing
            </button>
          </>
        ) : confirming ? (
          <span className="flex items-center gap-2 text-xs">
            Lock this inspection for review?
            <button type="button" onClick={() => void setStatus("ready_for_review")} className="rounded bg-violet-700 px-2 py-1 font-medium text-white" data-testid="confirm-ready">
              Yes, mark ready
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="rounded border border-gray-300 px-2 py-1">
              Cancel
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={!progress.readyForReview}
            title={progress.readyForReview ? "" : `${progress.pendingItems.length} item(s) still pending`}
            className="rounded bg-violet-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-600 disabled:cursor-not-allowed disabled:bg-gray-300"
            data-testid="mark-ready"
          >
            Mark ready for review
          </button>
        )}
      </div>
      {message ? (
        <p role="status" className={`mt-2 text-xs ${message.ok ? "text-teal-700" : "text-red-700"}`}>
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
