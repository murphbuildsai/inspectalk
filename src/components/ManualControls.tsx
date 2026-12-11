"use client";

import { useEffect, useRef, useState } from "react";
import { SEVERITIES } from "@/domain/schemas";
import { isAddedItem, isAddedRoom } from "@/domain/additions";
import { CHECKLIST_LABEL, severityLabel } from "@/domain/labels";
import { isLocked } from "@/domain/status";
import type { Inspection, Room, Severity } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";

export function ManualControls({ room, inspection }: { room: Room; inspection: Inspection }) {
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<Severity>("minor");
  const [itemId, setItemId] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const [addingItem, setAddingItem] = useState(false);
  const [newItem, setNewItem] = useState("");
  // D-072: the item whose "couldn't inspect" reason box is open, and the reason typed so far.
  const [limitFor, setLimitFor] = useState<string | null>(null);
  const [limitNote, setLimitNote] = useState("");

  const roomState = inspection.rooms.find((r) => r.roomId === room.id);
  const locked = isLocked(inspection);

  // Statuses as last shown, so only a real change (by Avery or by hand) gets the highlight, not a room switch.
  const shown = useRef(new Map<string, string>());
  useEffect(() => {
    for (const c of roomState?.checklist ?? []) shown.current.set(`${room.id}:${c.itemId}`, c.status);
  });

  async function addItem(event: React.FormEvent) {
    event.preventDefault();
    const result = await inspectionService.addChecklistItem({ roomId: room.id, label: newItem }, "inspector", "manual-ui");
    setFeedback({ ok: result.ok, message: result.message });
    if (result.ok) {
      setNewItem("");
      setAddingItem(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const result = await inspectionService.recordFinding(
      { roomId: room.id, description, severity, ...(itemId ? { checklistItemId: itemId } : {}) },
      "inspector",
      "manual-ui",
    );
    setFeedback({ ok: result.ok, message: result.message });
    if (result.ok && !result.value.duplicate) setDescription("");
  }

  async function setItem(checklistItemId: string, status: "satisfactory" | "attention" | "pending") {
    const result = await inspectionService.setChecklistStatus({ roomId: room.id, checklistItemId, status }, "inspector", "manual-ui");
    setFeedback({ ok: result.ok, message: result.message });
  }

  async function markNotInspected(event: React.FormEvent, checklistItemId: string) {
    event.preventDefault();
    const result = await inspectionService.setChecklistStatus(
      { roomId: room.id, checklistItemId, status: "not_inspected", note: limitNote },
      "inspector",
      "manual-ui",
    );
    setFeedback({ ok: result.ok, message: result.message });
    if (result.ok) {
      setLimitFor(null);
      setLimitNote("");
    }
  }

  async function sendInvalidPayload() {
    // Deliberately invalid: exercises the same validation path agent tool calls use.
    const result = await inspectionService.recordFinding(
      { roomId: room.id, description: "Test invalid severity", severity: "catastrophic" },
      "inspector",
      "manual-ui",
    );
    setFeedback({ ok: result.ok, message: result.message });
  }

  return (
    <section className="rounded-xl border border-draft bg-sheet shadow-panel p-4" data-testid="manual-controls">
      <h2 className="mb-3 font-drafted text-base font-semibold">
        {room.name} checklist
      </h2>

      <ul className="mb-4 grid grid-cols-1 gap-2">
        {room.checklist.map((item) => {
          const itemState = roomState?.checklist.find((c) => c.itemId === item.id);
          const status = itemState?.status ?? "pending";
          const before = shown.current.get(`${room.id}:${item.id}`);
          const changed = before !== undefined && before !== status;
          return (
            <li key={item.id} className={`rounded-lg border border-draft-soft bg-vellum p-2 text-sm ${changed ? "flash" : ""}`}>
              <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
                <span className="min-w-0 font-medium">
                  {item.label}
                  {isAddedItem(inspection, room.id, item.id) && !isAddedRoom(inspection, room.id) ? (
                    <span className="ml-1.5 rounded border border-dashed border-draft px-1 text-[10px] font-normal text-pencil">added</span>
                  ) : null}
                </span>
                {/* The pressed button shows the status; this keeps it for screen readers and tests. */}
                <span
                  className="sr-only"
                  data-testid={`checklist-${item.id}`}
                  data-status={status}
                >
                  {CHECKLIST_LABEL[status]}
                </span>
              </div>
              <span className="block">
                <span role="group" aria-label={`${item.label} status`} className="grid grid-cols-3 overflow-hidden rounded-md border border-draft bg-sheet">
                  {(["satisfactory", "attention", "pending"] as const).map((s) => {
                    const pressed = status === s;
                    const on =
                      s === "satisfactory" ? "bg-stamp text-white" : s === "attention" ? "bg-redline text-white" : "bg-draft-soft text-graphite";
                    return (
                      <button
                        key={s}
                        type="button"
                        disabled={locked}
                        aria-pressed={pressed}
                        onClick={() => (pressed ? undefined : void setItem(item.id, s))}
                        title={`Mark ${CHECKLIST_LABEL[s].toLowerCase()}`}
                        aria-label={`Mark ${item.label} ${CHECKLIST_LABEL[s].toLowerCase()}`}
                        data-testid={`set-${item.id}-${s}`}
                        className={`tap flex h-11 min-w-0 items-center justify-center gap-1 border-l border-draft px-1 text-[12px] transition-colors sm:gap-1.5 sm:text-[13px] first:border-l-0 disabled:cursor-not-allowed ${
                          pressed ? `${on} font-semibold` : "text-pencil hover:bg-vellum disabled:opacity-40"
                        }`}
                      >
                        <StatusIcon status={s} />
                        <span>{s === "satisfactory" ? "Satisfactory" : s === "attention" ? "Attention" : "Pending"}</span>
                      </button>
                    );
                  })}
                </span>
              </span>
              {status === "not_inspected" ? (
                <p className="mt-1.5 px-1 text-xs text-graphite" data-testid={`limitation-${item.id}`}>
                  <span className="font-semibold">Not inspected</span>
                  {itemState?.note ? ` — ${itemState.note}` : ""}
                </p>
              ) : null}
              {!locked && limitFor === item.id ? (
                <form onSubmit={(e) => void markNotInspected(e, item.id)} className="mt-1.5 flex gap-2" data-testid={`limitation-form-${item.id}`}>
                  <label htmlFor={`limit-${item.id}`} className="sr-only">Why couldn&apos;t you inspect {item.label}?</label>
                  <input
                    id={`limit-${item.id}`}
                    value={limitNote}
                    onChange={(e) => setLimitNote(e.target.value)}
                    placeholder="Why? e.g. viewed from the hatch only"
                    maxLength={160}
                    autoFocus
                    className="tap min-w-0 flex-1 rounded-md border border-draft bg-sheet px-2 py-1.5 text-xs"
                  />
                  <button type="submit" disabled={limitNote.trim().length < 3} className="tap rounded-md border border-graphite px-2 py-1.5 text-xs font-medium hover:bg-sheet disabled:opacity-40">
                    Save
                  </button>
                  <button type="button" onClick={() => { setLimitFor(null); setLimitNote(""); }} className="tap rounded-md px-2 py-1.5 text-xs text-pencil hover:text-graphite">
                    Cancel
                  </button>
                </form>
              ) : !locked && status !== "not_inspected" ? (
                <button
                  type="button"
                  onClick={() => { setLimitFor(item.id); setLimitNote(""); }}
                  className="mt-1 px-1 text-[11px] text-pencil underline-offset-2 hover:text-graphite hover:underline"
                  data-testid={`not-inspected-${item.id}`}
                >
                  Couldn&apos;t inspect?
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>

      {!locked ? (
        addingItem ? (
          <form onSubmit={(e) => void addItem(e)} className="-mt-2 mb-4 flex gap-2" data-testid="add-item-form">
            <label htmlFor="add-item-label" className="sr-only">
              New checklist item for {room.name}
            </label>
            <input
              id="add-item-label"
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              placeholder="e.g. Closet door"
              maxLength={60}
              autoFocus
              className="tap min-w-0 flex-1 rounded border border-draft bg-sheet px-2 py-1.5 text-sm"
            />
            <button type="submit" className="tap rounded bg-graphite px-3 py-1.5 text-sm font-medium text-white hover:bg-graphite/90" data-testid="add-item-submit">
              Add
            </button>
            <button type="button" onClick={() => setAddingItem(false)} className="tap rounded border border-draft px-3 py-1.5 text-sm hover:bg-vellum">
              Cancel
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAddingItem(true)}
            className="tap -mt-2 mb-3 text-xs font-medium text-ink underline-offset-2 hover:underline lg:min-h-0"
            data-testid="add-item-open"
          >
            Add an item to {room.name}
          </button>
        )
      ) : null}

      {locked ? (
        <p className="mb-2 text-xs text-pencil" data-testid="locked-note">
          {inspection.status === "approved"
            ? "This inspection is approved and final. To record more, start a new one from the account menu."
            : "Locked for review. Reopen it to make changes."}
        </p>
      ) : null}
      {/* A disabled fieldset disables every control inside the form while locked. */}
      <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0 disabled:opacity-50">
      <form onSubmit={(e) => void submit(e)} className="grid grid-cols-2 gap-2 [&>input]:col-span-2 [&>button]:col-span-2 sm:[&>button]:col-span-1 sm:[&>button]:col-start-2">
        <label className="sr-only" htmlFor="finding-description">
          Finding description
        </label>
        <input
          id="finding-description"
          data-testid="finding-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Scratched cabinet door"
          maxLength={280}
          className="tap min-w-0 rounded border border-draft bg-sheet px-2 py-1.5 text-sm"
        />
        <label className="sr-only" htmlFor="finding-severity">
          Severity
        </label>
        <select
          id="finding-severity"
          data-testid="finding-severity"
          value={severity}
          onChange={(e) => setSeverity(e.target.value as Severity)}
          className="tap min-w-0 rounded border border-draft bg-sheet px-2 py-1.5 text-sm"
        >
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {severityLabel(s)}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="finding-item">
          Checklist item
        </label>
        <select
          id="finding-item"
          value={itemId}
          onChange={(e) => setItemId(e.target.value)}
          className="tap min-w-0 rounded border border-draft bg-sheet px-2 py-1.5 text-sm"
        >
          <option value="">No checklist item</option>
          {room.checklist.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          data-testid="record-finding"
          className="tap rounded bg-graphite px-3 py-1.5 text-sm font-medium text-white hover:bg-graphite/90"
        >
          Record finding
        </button>
      </form>
      </fieldset>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        {feedback ? (
          <p
            role="status"
            data-testid="manual-feedback"
            className={`text-xs ${feedback.ok ? "text-stamp" : "text-redline"}`}
          >
            {feedback.ok ? "✓ " : "✗ Rejected: "}
            {feedback.message}
          </p>
        ) : null}
      </div>
      <details className="mt-2 text-xs text-pencil" data-testid="developer-checks">
        <summary className="tap inline-flex cursor-pointer items-center lg:list-item">Developer checks</summary>
        <button
          type="button"
          onClick={() => void sendInvalidPayload()}
          data-testid="send-invalid"
          className="tap mt-1 block underline hover:text-graphite lg:min-h-0"
        >
          Submit an invalid severity (shows the validation error)
        </button>
      </details>
    </section>
  );
}

/** Shape as well as colour for each status (never colour alone). */
function StatusIcon({ status }: { status: "satisfactory" | "attention" | "pending" }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {status === "satisfactory" ? (
        <path d="M3 8.5l3.2 3L13 4.5" />
      ) : status === "attention" ? (
        <>
          <path d="M8 2.5l6 11H2z" />
          <path d="M8 7v2.5M8 11.6v.1" />
        </>
      ) : (
        <path d="M4 8h8" />
      )}
    </svg>
  );
}
