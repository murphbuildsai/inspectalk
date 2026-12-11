"use client";

import { useEffect, useId, useRef, useState } from "react";
import { INSPECTION_STATUS_LABEL, INSPECTION_STATUS_PILL } from "@/domain/labels";
import type { InspectionTemplate } from "@/domain/templates";
import type { Inspection } from "@/domain/types";
import { CLIENT_HEADER } from "@/napster/avery-session";

/** Fired by other parts of the page (e.g. the demo banner) to open the New inspection form. */
export const OPEN_NEW_INSPECTION_EVENT = "inspectalk:new-inspection";

type ListItem = {
  id: string;
  propertyName: string;
  addressLabel: string;
  type: Inspection["type"];
  status: Inspection["status"];
  updatedAt: string;
  isDemo: boolean;
};

const TYPE_LABEL: Record<Inspection["type"], string> = {
  move_out: "Move-out",
  move_in: "Move-in",
  annual: "Annual",
  home_inspection: "Home inspection",
  custom: "Custom",
};

/**
 * New inspection (template + property) and the list of earlier inspections (D-072). Both reload the page
 * on success: the server renders the new current inspection and live sync re-subscribes.
 */
export function InspectionsDialog({ mode, onClose }: { mode: "new" | "list"; onClose: () => void }) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-sheet p-5 shadow-panel outline-none sm:rounded-2xl"
        data-testid={`inspections-dialog-${mode}`}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={titleId} className="font-drafted text-lg font-bold">
            {mode === "new" ? "New inspection" : "Your inspections"}
          </h2>
          <button type="button" onClick={onClose} className="tap rounded-md px-2 py-1 text-sm text-pencil hover:bg-vellum" aria-label="Close">
            ✕
          </button>
        </div>
        {mode === "new" ? <NewInspectionForm /> : <InspectionList />}
      </div>
    </div>
  );
}

function NewInspectionForm() {
  const [templates, setTemplates] = useState<{ builtIn: InspectionTemplate[]; mine: InspectionTemplate[] } | null>(null);
  const [templateId, setTemplateId] = useState("builtin-move-out");
  const [propertyName, setPropertyName] = useState("");
  const [addressLabel, setAddressLabel] = useState("");
  // Report details (D-079), all optional except the date, which defaults to today.
  const [inspectedOn, setInspectedOn] = useState(localToday);
  const [tenantNames, setTenantNames] = useState("");
  const [landlordName, setLandlordName] = useState("");
  const [clientName, setClientName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/templates", { cache: "no-store", headers: { ...CLIENT_HEADER } })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => setTemplates(body ?? { builtIn: [], mine: [] }))
      .catch(() => setTemplates({ builtIn: [], mine: [] }));
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/inspections", {
      method: "POST",
      headers: { ...CLIENT_HEADER, "Content-Type": "application/json" },
      body: JSON.stringify({
        templateId,
        propertyName,
        addressLabel,
        details: rental
          ? { inspectedOn: inspectedOn || null, tenantNames: tenantNames.trim() || null, landlordName: landlordName.trim() || null }
          : { inspectedOn: inspectedOn || null, clientName: clientName.trim() || null },
      }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { inspection?: unknown; error?: string; message?: string } | null;
    if (res?.ok && body?.inspection) return window.location.reload();
    setBusy(false);
    setError(
      body?.error === "PLAN_REQUIRED"
        ? (body.message ?? "Your trial has ended. Choose a plan on the Pricing page to start new inspections.")
        : "Couldn't start the inspection. Check the details and try again.",
    );
  }

  const all = templates ? [...templates.mine, ...templates.builtIn] : [];
  const selected = all.find((t) => t.id === templateId);
  const rental = RENTAL_TYPES.has(selected?.type ?? "move_out");
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4 text-sm" data-testid="new-inspection-form">
      <fieldset>
        <legend className="mb-2 font-medium">Template</legend>
        {!templates ? (
          <p className="text-pencil">Loading templates…</p>
        ) : (
          <div className="grid gap-2">
            {all.map((t) => (
              <label
                key={t.id}
                className={`tap flex cursor-pointer gap-3 rounded-lg border p-3 ${templateId === t.id ? "border-ink bg-ink-wash" : "border-draft hover:bg-vellum"}`}
              >
                <input type="radio" name="template" value={t.id} checked={templateId === t.id} onChange={() => setTemplateId(t.id)} className="mt-1" />
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {t.name}
                    {templates.mine.some((m) => m.id === t.id) ? <span className="ml-1.5 text-[11px] font-normal text-pencil">Yours</span> : null}
                  </span>
                  <span className="block text-xs text-pencil">
                    {t.rooms.length} rooms · {t.rooms.reduce((n, r) => n + r.checklist.length, 0)} items
                    {t.description ? ` · ${t.description}` : ""}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <label className="block">
        <span className="mb-1 block font-medium">Property name</span>
        <input
          required
          maxLength={80}
          value={propertyName}
          onChange={(e) => setPropertyName(e.target.value)}
          placeholder="e.g. Maple Court, Unit 4"
          className="tap w-full rounded-md border border-draft bg-sheet px-3 py-2"
          data-testid="new-property-name"
        />
      </label>
      <label className="block">
        <span className="mb-1 block font-medium">Address</span>
        <input
          required
          maxLength={160}
          value={addressLabel}
          onChange={(e) => setAddressLabel(e.target.value)}
          placeholder="Street, city"
          autoComplete="street-address"
          className="tap w-full rounded-md border border-draft bg-sheet px-3 py-2"
          data-testid="new-property-address"
        />
      </label>

      <fieldset className="space-y-3 rounded-lg border border-draft-soft p-3">
        <legend className="px-1 font-medium">For the report <span className="font-normal text-pencil">(optional, you can change these later)</span></legend>
        <label className="block">
          <span className="mb-1 block text-xs font-medium">Inspection date</span>
          <input
            type="date"
            value={inspectedOn}
            max={localToday()}
            onChange={(e) => setInspectedOn(e.target.value)}
            className="tap w-full rounded-md border border-draft bg-sheet px-3 py-2"
            data-testid="new-inspected-on"
          />
        </label>
        {rental ? (
          <>
            <DetailInput label="Tenant name(s)" value={tenantNames} onChange={setTenantNames} max={160} placeholder="e.g. Jordan Lee, Sam Rivera" testId="new-tenant-names" />
            <DetailInput label="Landlord / manager" value={landlordName} onChange={setLandlordName} max={80} placeholder="Name or company" testId="new-landlord-name" />
          </>
        ) : (
          <DetailInput label="Client" value={clientName} onChange={setClientName} max={80} placeholder="Who the inspection is for" testId="new-client-name" />
        )}
      </fieldset>

      {error ? <p role="alert" className="text-xs text-redline">{error}</p> : null}
      <button
        type="submit"
        disabled={busy || !templates || !propertyName.trim() || !addressLabel.trim()}
        className="tap w-full rounded-md bg-ink px-4 py-2.5 font-semibold text-white hover:bg-ink/90 disabled:opacity-50"
      >
        {busy ? "Starting…" : "Start inspection"}
      </button>
      <p className="text-xs text-pencil">Your current inspection is kept. Rooms and items can still be added during the inspection.</p>
    </form>
  );
}

const RENTAL_TYPES = new Set(["move_in", "move_out", "annual"]);

/** Today's date in the user's own time zone, as YYYY-MM-DD. */
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function DetailInput({ label, value, onChange, max, placeholder, testId }: {
  label: string; value: string; onChange: (v: string) => void; max: number; placeholder: string; testId: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium">{label}</span>
      <input
        maxLength={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="tap w-full rounded-md border border-draft bg-sheet px-3 py-2"
        data-testid={testId}
      />
    </label>
  );
}

function InspectionList() {
  const [items, setItems] = useState<ListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/inspections?list=1", { cache: "no-store", headers: { ...CLIENT_HEADER } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("list"))))
      .then((body: { inspections: ListItem[] }) => setItems(body.inspections))
      .catch(() => setError("Couldn't load your inspections."));
  }, []);

  async function open(id: string) {
    const res = await fetch(`/api/inspections/${id}/open`, { method: "POST", headers: { ...CLIENT_HEADER } }).catch(() => null);
    if (res?.ok) window.location.reload();
    else setError("Couldn't open that inspection.");
  }

  if (error) return <p role="alert" className="text-sm text-redline">{error}</p>;
  if (!items) return <p className="text-sm text-pencil">Loading…</p>;
  if (items.length === 0) return <p className="text-sm text-pencil">No inspections yet.</p>;
  return (
    <ul className="divide-y divide-draft-soft text-sm" data-testid="inspection-list">
      {items.map((item, index) => (
        <li key={item.id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">
              {item.propertyName}
              {item.isDemo ? <span className="ml-1.5 text-[11px] font-normal text-pencil">Demo</span> : null}
            </p>
            <p className="truncate text-xs text-pencil">
              {TYPE_LABEL[item.type]} · {item.addressLabel} · {new Date(item.updatedAt).toLocaleDateString()}
            </p>
          </div>
          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] ${INSPECTION_STATUS_PILL[item.status]}`}>
            {INSPECTION_STATUS_LABEL[item.status]}
          </span>
          {index === 0 ? (
            <span className="w-14 shrink-0 text-right text-xs text-pencil">Open</span>
          ) : (
            <button type="button" onClick={() => void open(item.id)} className="tap w-14 shrink-0 rounded-md border border-draft px-2 py-1 text-xs hover:bg-vellum">
              Open
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
