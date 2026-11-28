"use client";

import { useState } from "react";
import { severityLabel } from "@/domain/labels";
import { SEVERITIES } from "@/domain/schemas";
import type { Finding, Inspection, Property, Severity } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";
import { FindingPhotos } from "./FindingPhotos";

const SEVERITY_STYLE: Record<Severity, string> = {
  cosmetic: "bg-draft-soft text-graphite",
  minor: "bg-draft-soft text-graphite",
  moderate: "bg-redline-wash text-redline",
  major: "bg-redline text-white",
};

/** Recorded in the last few seconds: animate it in once (D-063). Older findings render still, even after a reload. */
const isNew = (recordedAt: string) => Date.now() - Date.parse(recordedAt) < 4000;

export function FindingsList({ property, inspection }: { property: Property; inspection: Inspection }) {
  const active = inspection.findings.filter((f) => f.status === "active").length;
  const locked = inspection.status === "ready_for_review" || inspection.status === "approved";
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  return (
    <section className="rounded-xl border border-draft bg-sheet shadow-panel p-4">
      <h2 className="mb-3 font-drafted text-base font-semibold">
        Findings ({active}
        {inspection.findings.length > active ? `, ${inspection.findings.length - active} removed` : ""})
      </h2>
      {inspection.findings.length === 0 ? (
        <p className="text-sm text-pencil">No findings recorded yet.</p>
      ) : (
        <ul className="divide-y divide-draft-soft" data-testid="findings-list">
          {[...inspection.findings].reverse().map((f) => (
            <FindingRow key={f.id} finding={f} property={property} locked={locked} onResult={setFeedback} />
          ))}
        </ul>
      )}
      {feedback ? (
        <p role="status" className={`mt-2 text-xs ${feedback.ok ? "text-stamp" : "text-redline"}`} data-testid="finding-feedback">
          {feedback.message}
        </p>
      ) : null}
    </section>
  );
}

function FindingRow({
  finding: f,
  property,
  locked,
  onResult,
}: {
  finding: Finding;
  property: Property;
  locked: boolean;
  onResult: (r: { ok: boolean; message: string }) => void;
}) {
  const [removing, setRemoving] = useState(false);
  const [reason, setReason] = useState("");
  const room = property.rooms.find((r) => r.id === f.roomId);
  const item = room?.checklist.find((c) => c.id === f.checklistItemId);
  const voided = f.status === "voided";

  async function changeSeverity(severity: Severity) {
    const r = await inspectionService.updateFinding({ findingId: f.id, severity }, "inspector", "manual-ui");
    onResult({ ok: r.ok, message: r.message });
  }

  async function remove() {
    const r = await inspectionService.voidFinding({ findingId: f.id, reason }, "inspector", "manual-ui");
    onResult({ ok: r.ok, message: r.message });
    if (r.ok) setRemoving(false);
  }

  return (
    <li className={`-mx-2 rounded-lg px-2 py-2 text-sm ${voided ? "opacity-60" : ""} ${isNew(f.recordedAt) ? "enter" : ""}`} data-testid="finding" data-status={f.status}>
      <div className="flex flex-wrap items-center gap-2">
        {voided ? (
          <span className="rounded bg-draft-soft px-2 py-0.5 text-xs font-medium text-pencil">removed</span>
        ) : locked ? (
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${SEVERITY_STYLE[f.severity]}`}>{severityLabel(f.severity)}</span>
        ) : (
          <select
            aria-label={`Severity of ${f.id}`}
            value={f.severity}
            onChange={(e) => void changeSeverity(e.target.value as Severity)}
            className={`rounded px-1 py-0.5 text-xs font-medium ${SEVERITY_STYLE[f.severity]}`}
            data-testid={`severity-${f.id}`}
          >
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {severityLabel(s)}
              </option>
            ))}
          </select>
        )}
        <span className={`font-medium ${voided ? "line-through" : ""}`}>{f.description}</span>
        {!voided && !locked ? (
          removing ? (
            <span className="ml-auto flex items-center gap-1">
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason, e.g. recorded by mistake"
                maxLength={200}
                aria-label={`Reason for removing ${f.id}`}
                className="w-48 rounded-md border border-draft px-2 py-0.5 text-xs"
                data-testid={`void-reason-${f.id}`}
              />
              <button type="button" onClick={() => void remove()} className="rounded bg-redline px-2 py-0.5 text-xs text-white" data-testid={`void-confirm-${f.id}`}>
                Remove
              </button>
              <button type="button" onClick={() => setRemoving(false)} className="rounded border border-draft px-2 py-0.5 text-xs">
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setRemoving(true)} className="ml-auto text-xs text-pencil underline hover:text-redline" data-testid={`void-${f.id}`}>
              Remove…
            </button>
          )
        ) : null}
      </div>
      <p className="mt-0.5 text-xs text-pencil">
        {room?.name}
        {item ? `, ${item.label}` : ""}. Reported by the inspector, recorded via{" "}
        {f.recordedBy === "avery" ? "Avery (tool call)" : "manual control"}
        {f.updatedAt && !voided ? ", edited" : ""}.{" "}
        <span className="tabular-nums">{f.id}</span>
        {f.voided ? ` Removed by ${f.voided.by === "avery" ? "Avery" : "the inspector"}: “${f.voided.reason}”` : ""}
      </p>
      <FindingPhotos finding={f} locked={locked} onResult={onResult} />
    </li>
  );
}
