"use client";

import { useEffect, useState } from "react";
import { checklistLabel } from "@/domain/labels";
import { COMPARISON_LABEL, formatInspectionDate, type ComparisonChange, type ReportComparison } from "@/domain/report";
import type { Inspection } from "@/domain/types";
import { CLIENT_HEADER } from "@/napster/avery-session";
import { inspectionService } from "@/services/inspection-service";

type ListItem = { id: string; propertyName: string; addressLabel: string; type: Inspection["type"]; status: Inspection["status"]; updatedAt: string; isDemo: boolean };

export const CHANGE_TONE: Record<ComparisonChange, string> = {
  new_issue: "bg-redline text-white",
  still_noted: "bg-redline-wash text-redline",
  improved: "bg-stamp/10 text-stamp",
  no_change: "text-pencil",
  not_compared: "text-pencil",
  not_in_move_in: "text-pencil",
};

/**
 * Move-in comparison picker (D-080): for move-out and annual inspections in cloud mode. The server copies the
 * chosen move-in's results into this inspection (frozen), so the comparison doesn't drift if the move-in changes.
 */
export function MoveInComparisonPicker({ inspection, propertyName }: { inspection: Inspection; propertyName: string }) {
  const locked = inspection.status === "approved";
  const [options, setOptions] = useState<ListItem[] | null>(null);
  const [choice, setChoice] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "busy" } | { kind: "error" | "done"; text: string }>({ kind: "idle" });

  useEffect(() => {
    if (locked) return;
    let active = true;
    fetch("/api/inspections?list=1", { cache: "no-store", headers: { ...CLIENT_HEADER } })
      .then((r) => (r.ok ? (r.json() as Promise<{ inspections: ListItem[] }>) : { inspections: [] }))
      .then((body) => {
        if (!active) return;
        const sameName = (i: ListItem) => i.propertyName.trim().toLowerCase() === propertyName.trim().toLowerCase();
        const moveIns = body.inspections
          .filter((i) => i.type === "move_in" && i.id !== inspection.id && !i.isDemo)
          .sort((a, b) => Number(sameName(b)) - Number(sameName(a)));
        setOptions(moveIns);
        setChoice((current) => current || moveIns[0]?.id || "");
      })
      .catch(() => active && setOptions([]));
    return () => {
      active = false;
    };
  }, [locked, inspection.id, propertyName]);

  async function link(baselineInspectionId: string | null) {
    setState({ kind: "busy" });
    const r = await inspectionService.setBaseline({ baselineInspectionId });
    setState(r.ok ? { kind: "done", text: r.message } : { kind: "error", text: r.message });
  }

  const linked = inspection.baseline;
  return (
    <section className="no-print rounded-xl border border-draft-soft bg-sheet p-4 text-sm" aria-label="Move-in comparison" data-testid="move-in-comparison">
      <h3 className="font-semibold">Compare with move-in</h3>
      {linked ? (
        <p className="mt-1">
          Comparing with the move-in of <strong>{formatInspectionDate(linked.inspectedOn)}</strong> ({linked.propertyName}, v{linked.version}
          {linked.approvedBy ? `, approved by ${linked.approvedBy}` : ", not approved"}).
        </p>
      ) : (
        <p className="mt-1 text-pencil">Show each item&apos;s move-in condition beside today&apos;s, and which issues are new.</p>
      )}
      {locked ? null : options === null ? (
        <p className="mt-2 text-pencil">Loading your move-in inspections…</p>
      ) : options.length === 0 ? (
        <p className="mt-2 text-pencil">You have no move-in inspections yet. Start one with the Move-in template when a tenant moves in.</p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            value={choice}
            onChange={(e) => setChoice(e.target.value)}
            className="tap min-w-0 flex-1 rounded-md border border-draft bg-white px-3 py-2"
            aria-label="Move-in inspection"
            data-testid="move-in-select"
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.propertyName} · {o.addressLabel} · {new Date(o.updatedAt).toLocaleDateString()}
                {o.status === "approved" ? " · approved" : ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!choice || state.kind === "busy"}
            onClick={() => void link(choice)}
            className="tap rounded-md bg-ink px-4 py-2 font-semibold text-white hover:bg-ink/90 disabled:opacity-50"
          >
            {linked ? "Update comparison" : "Compare"}
          </button>
          {linked ? (
            <button type="button" disabled={state.kind === "busy"} onClick={() => void link(null)} className="tap px-2 py-2 text-pencil underline">
              Remove
            </button>
          ) : null}
        </div>
      )}
      {state.kind === "done" || state.kind === "error" ? (
        <p role="status" className={`mt-2 text-xs ${state.kind === "error" ? "text-redline" : "text-stamp"}`}>{state.text}</p>
      ) : null}
    </section>
  );
}

/** The comparison table inside the on-screen report (D-080). */
export function ComparisonSection({ comparison }: { comparison: ReportComparison }) {
  const c = comparison.counts;
  return (
    <section className="mt-6" aria-label="Move-in comparison" data-testid="comparison-section">
      <h3 className="font-drafted mb-1 text-base font-semibold">Move-in comparison</h3>
      <p className="text-sm text-pencil">
        Compared with the move-in inspection of {formatInspectionDate(comparison.moveIn.inspectedOn)}
        {comparison.moveIn.approvedBy ? `, approved by ${comparison.moveIn.approvedBy}` : " (not approved)"}.{" "}
        {c.new_issue} new · {c.still_noted} noted at move-in · {c.improved} improved
      </p>
      {comparison.rooms.map((room) => (
        <div key={room.id} className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <caption className="py-1 text-left font-semibold">{room.name}</caption>
            <thead className="text-[11px] text-pencil">
              <tr><th className="py-1 pr-3 font-normal">Item</th><th className="py-1 pr-3 font-normal">Move-in</th><th className="py-1 pr-3 font-normal">Now</th><th className="py-1 font-normal">Change</th></tr>
            </thead>
            <tbody>
              {room.items.map((item) => (
                <tr key={item.label} className="border-t border-draft-soft align-top">
                  <td className="py-1.5 pr-3">{item.label}</td>
                  <td className="py-1.5 pr-3">
                    {item.moveIn ? checklistLabel(item.moveIn.status) : "—"}
                    {item.moveIn?.findings.map((f, i) => <span key={i} className="block text-xs text-pencil">{f.severity}: {f.description}</span>)}
                  </td>
                  <td className="py-1.5 pr-3">{checklistLabel(item.moveOut.status)}</td>
                  <td className="py-1.5"><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${CHANGE_TONE[item.change]}`}>{COMPARISON_LABEL[item.change]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}
