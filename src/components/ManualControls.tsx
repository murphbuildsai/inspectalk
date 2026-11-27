"use client";

import { useState } from "react";
import { SEVERITIES } from "@/domain/schemas";
import { isAddedItem, isAddedRoom } from "@/domain/additions";
import { CHECKLIST_LABEL, CHECKLIST_PILL, severityLabel } from "@/domain/labels";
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

  const roomState = inspection.rooms.find((r) => r.roomId === room.id);
  const locked = isLocked(inspection);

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
    <section className="rounded-lg border border-draft bg-sheet p-4" data-testid="manual-controls">
      <h2 className="mb-3 font-drafted text-base font-semibold">
        {room.name} checklist
      </h2>

      <ul className="mb-4 grid grid-cols-1 gap-1">
        {room.checklist.map((item) => {
          const status = roomState?.checklist.find((c) => c.itemId === item.id)?.status ?? "pending";
          return (
            <li key={item.id} className="flex items-center justify-between gap-2 rounded-md bg-vellum py-1 pl-2 pr-1 text-sm">
              <span className="min-w-0">
                {item.label}
                {isAddedItem(inspection, room.id, item.id) && !isAddedRoom(inspection, room.id) ? (
                  <span className="ml-1.5 rounded border border-dashed border-draft px-1 text-[10px] text-pencil">added</span>
                ) : null}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {/* The status word shows from sm up; on phones the pressed button carries it (glyph + colour). */}
                <span
                  className={`sr-only rounded-full px-2 py-0.5 text-[11px] font-semibold sm:not-sr-only ${CHECKLIST_PILL[status]}`}
                  data-testid={`checklist-${item.id}`}
                  data-status={status}
                >
                  {CHECKLIST_LABEL[status]}
                </span>
                <span role="group" aria-label={`${item.label} status`} className="flex overflow-hidden rounded-md border border-draft bg-sheet">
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
                        className={`tap w-8 border-l border-draft text-sm leading-7 first:border-l-0 disabled:cursor-not-allowed ${
                          pressed ? `${on} font-bold` : "text-pencil hover:bg-vellum disabled:opacity-40"
                        }`}
                      >
                        {s === "satisfactory" ? "✓" : s === "attention" ? "!" : "–"}
                      </button>
                    );
                  })}
                </span>
              </span>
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
