"use client";

import { useEffect, useState } from "react";
import type { Inspection } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";

type Details = Inspection["details"];
type Field = keyof Details;

const RENTAL_TYPES = new Set<Inspection["type"]>(["move_in", "move_out", "annual"]);

/**
 * Report cover details and signers (D-079): inspection date, inspector, license, and the parties who sign.
 * Saved through the engine (setReportDetails, inspector only, audited). Read-only once the report is approved.
 */
export function ReportDetailsPanel({ inspection }: { inspection: Inspection }) {
  const rental = RENTAL_TYPES.has(inspection.type);
  const locked = inspection.status === "approved";
  const [form, setForm] = useState<Record<Field, string>>(() => toForm(inspection.details));
  const [state, setState] = useState<{ kind: "idle" | "saving" } | { kind: "done" | "error"; text: string }>({ kind: "idle" });

  // Pick up changes saved elsewhere (another device, or a fresh load) while nothing is being edited.
  const stored = JSON.stringify(inspection.details);
  useEffect(() => {
    setForm(toForm(inspection.details));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored]);

  const fields: { key: Field; label: string; max: number; type?: string; hint?: string; placeholder?: string }[] = [
    { key: "inspectedOn", label: "Inspection date", max: 10, type: "date" },
    { key: "inspectorName", label: "Inspector", max: 80, placeholder: "Your name" },
    { key: "inspectorLicense", label: "License number", max: 40, hint: "For licensed home inspectors" },
    ...(rental
      ? [
          { key: "tenantNames" as const, label: "Tenant name(s)", max: 160, placeholder: "e.g. Jordan Lee, Sam Rivera" },
          { key: "landlordName" as const, label: "Landlord / manager", max: 80, placeholder: "Name or company" },
        ]
      : [{ key: "clientName" as const, label: "Client", max: 80, placeholder: "Who the inspection is for" }]),
  ];

  const dirty = fields.some((f) => (form[f.key] || null) !== (inspection.details[f.key] ?? null));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setState({ kind: "saving" });
    const input = Object.fromEntries(fields.map((f) => [f.key, form[f.key].trim() || null]));
    const r = await inspectionService.setReportDetails(input);
    setState(r.ok ? { kind: "done", text: "Saved." } : { kind: "error", text: r.message });
  }

  if (locked) {
    return (
      <section className="no-print rounded-xl border border-draft-soft bg-sheet p-4 text-sm" aria-label="Report details" data-testid="report-details">
        <h3 className="font-semibold">Report details</h3>
        <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
          {fields.map((f) => (
            <div key={f.key}>
              <dt className="text-[11px] text-pencil">{f.label}</dt>
              <dd>{inspection.details[f.key] || "—"}</dd>
            </div>
          ))}
        </dl>
      </section>
    );
  }

  return (
    <form onSubmit={(e) => void save(e)} className="no-print rounded-xl border border-draft-soft bg-sheet p-4 text-sm" aria-label="Report details" data-testid="report-details">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">Report details</h3>
        <p className="text-xs text-pencil">Shown on the report and its signature page.</p>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((f) => (
          <label key={f.key} className="block">
            <span className="mb-1 block text-xs font-medium">{f.label}</span>
            <input
              type={f.type ?? "text"}
              maxLength={f.max}
              value={form[f.key]}
              placeholder={f.placeholder}
              onChange={(e) => {
                setForm({ ...form, [f.key]: e.target.value });
                setState({ kind: "idle" });
              }}
              className="tap w-full rounded-md border border-draft bg-white px-3 py-2"
              data-testid={`detail-${f.key}`}
            />
            {f.hint ? <span className="mt-0.5 block text-[11px] text-pencil">{f.hint}</span> : null}
          </label>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="submit"
          disabled={!dirty || state.kind === "saving"}
          className="tap rounded-md bg-ink px-4 py-2 font-semibold text-white hover:bg-ink/90 disabled:opacity-50"
        >
          {state.kind === "saving" ? "Saving…" : "Save details"}
        </button>
        {state.kind === "done" || state.kind === "error" ? (
          <p role="status" className={`text-xs ${state.kind === "error" ? "text-redline" : "text-stamp"}`}>
            {state.text}
          </p>
        ) : null}
      </div>
    </form>
  );
}

function toForm(details: Details): Record<Field, string> {
  return {
    inspectedOn: details.inspectedOn ?? "",
    inspectorName: details.inspectorName ?? "",
    inspectorLicense: details.inspectorLicense ?? "",
    tenantNames: details.tenantNames ?? "",
    landlordName: details.landlordName ?? "",
    clientName: details.clientName ?? "",
  };
}
