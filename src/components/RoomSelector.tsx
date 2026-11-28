"use client";

import { useState } from "react";
import { isAddedRoom } from "@/domain/additions";
import { isLocked } from "@/domain/status";
import type { Inspection, Property } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";

export function RoomSelector({ property, inspection }: { property: Property; inspection: Inspection }) {
  // Selecting a room is an engine change; the engine rejects it while locked, so don't offer it.
  const locked = isLocked(inspection);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  async function addRoom(event: React.FormEvent) {
    event.preventDefault();
    const result = await inspectionService.addRoom({ name }, "inspector", "manual-ui");
    setFeedback({ ok: result.ok, message: result.message });
    if (result.ok) {
      setName("");
      setAdding(false);
    }
  }

  return (
    <section className="rounded-xl border border-draft bg-sheet shadow-panel p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-drafted text-base font-semibold">Rooms</h2>
        {!locked && !adding ? (
          <button
            type="button"
            onClick={() => {
              setAdding(true);
              setFeedback(null);
            }}
            className="tap text-xs font-medium text-ink underline-offset-2 hover:underline lg:min-h-0"
            data-testid="add-room-open"
          >
            Add a room
          </button>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4" role="tablist" aria-label="Rooms">
        {property.rooms.map((room) => {
          const active = inspection.activeRoomId === room.id;
          // Open findings only: removed (voided) findings don't count.
          const count = inspection.findings.filter((f) => f.roomId === room.id && f.status === "active").length;
          return (
            <button
              key={room.id}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={locked}
              data-testid={`room-${room.id}`}
              onClick={() => void inspectionService.selectRoom({ roomId: room.id }, "inspector", "manual-ui")}
              className={`rounded-md border px-3 py-2 text-left text-sm transition disabled:cursor-not-allowed ${
                active
                  ? "border-ink bg-ink-wash font-semibold text-ink ring-2 ring-ink"
                  : `${isAddedRoom(inspection, room.id) ? "border-dashed" : ""} border-draft hover:bg-vellum disabled:opacity-60 disabled:hover:bg-transparent`
              }`}
            >
              {room.name}
              <span className={`block text-xs font-normal ${count ? "text-redline" : "text-pencil"}`}>
                {count ? `${count} open` : isAddedRoom(inspection, room.id) ? "Added" : "No findings"}
              </span>
            </button>
          );
        })}
      </div>

      {adding ? (
        <form onSubmit={(e) => void addRoom(e)} className="mt-3 flex gap-2" data-testid="add-room-form">
          <label htmlFor="add-room-name" className="sr-only">
            New room name
          </label>
          <input
            id="add-room-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Laundry room"
            maxLength={40}
            autoFocus
            className="tap min-w-0 flex-1 rounded border border-draft bg-sheet px-2 py-1.5 text-sm"
          />
          <button type="submit" className="tap rounded bg-graphite px-3 py-1.5 text-sm font-medium text-white hover:bg-graphite/90" data-testid="add-room-submit">
            Add
          </button>
          <button type="button" onClick={() => setAdding(false)} className="tap rounded border border-draft px-3 py-1.5 text-sm hover:bg-vellum">
            Cancel
          </button>
        </form>
      ) : null}
      {feedback ? (
        <p role="status" className={`mt-2 text-xs ${feedback.ok ? "text-stamp" : "text-redline"}`} data-testid="add-room-feedback">
          {feedback.message}
        </p>
      ) : null}
    </section>
  );
}
