"use client";

import { useState } from "react";
import { SEVERITIES } from "@/domain/schemas";
import { isLocked } from "@/domain/status";
import type { Inspection, Room, Severity } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";

export function ManualControls({ room, inspection }: { room: Room; inspection: Inspection }) {
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<Severity>("minor");
  const [itemId, setItemId] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const roomState = inspection.rooms.find((r) => r.roomId === room.id);
  const locked = isLocked(inspection);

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
            <li key={item.id} className="flex items-center justify-between gap-2 rounded-md bg-vellum px-2 py-1 text-sm">
              <span>{item.label}</span>
              <span className="flex items-center gap-1">
                <span
                  className={`text-xs ${
                    status === "attention" ? "font-semibold text-redline" : status === "satisfactory" ? "font-semibold text-stamp" : "text-pencil"
                  }`}
                  data-testid={`checklist-${item.id}`}
                >
                  {status}
                </span>
                {(["satisfactory", "attention", "pending"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={status === s || locked}
                    onClick={() => void setItem(item.id, s)}
                    title={`Mark ${s}`}
                    aria-label={`Mark ${item.label} ${s}`}
                    data-testid={`set-${item.id}-${s}`}
                    className="rounded border border-draft px-1.5 text-[11px] leading-5 hover:bg-sheet disabled:opacity-30"
                  >
                    {s === "satisfactory" ? "✓" : s === "attention" ? "!" : "–"}
                  </button>
                ))}
              </span>
            </li>
          );
        })}
      </ul>

      {locked ? (
        <p className="mb-2 text-xs text-pencil" data-testid="locked-note">
          {inspection.status === "approved"
            ? "This inspection is approved and final. Start a new inspection to record more."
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
          className="rounded border border-draft px-2 py-1.5 text-sm"
        />
        <label className="sr-only" htmlFor="finding-severity">
          Severity
        </label>
        <select
          id="finding-severity"
          data-testid="finding-severity"
          value={severity}
          onChange={(e) => setSeverity(e.target.value as Severity)}
          className="rounded border border-draft px-2 py-1.5 text-sm"
        >
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s}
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
          className="rounded border border-draft px-2 py-1.5 text-sm"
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
          className="rounded bg-graphite px-3 py-1.5 text-sm font-medium text-white hover:bg-graphite/90"
        >
          Record finding
        </button>
      </form>
      </fieldset>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void sendInvalidPayload()}
          data-testid="send-invalid"
          className="text-xs text-pencil underline hover:text-graphite"
        >
          Test: submit invalid severity
        </button>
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
    </section>
  );
}
