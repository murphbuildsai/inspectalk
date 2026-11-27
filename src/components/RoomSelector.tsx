"use client";

import { isLocked } from "@/domain/status";
import type { Inspection, Property } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";

export function RoomSelector({ property, inspection }: { property: Property; inspection: Inspection }) {
  // Selecting a room is an engine change; the engine rejects it while locked, so don't offer it.
  const locked = isLocked(inspection);
  return (
    <section className="rounded-lg border border-draft bg-sheet p-4">
      <h2 className="mb-3 font-drafted text-base font-semibold">Rooms</h2>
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
                  : "border-draft hover:bg-vellum disabled:opacity-60 disabled:hover:bg-transparent"
              }`}
            >
              {room.name}
              <span className={`block text-xs font-normal ${count ? "text-redline" : "text-pencil"}`}>
                {count ? `${count} open` : "No findings"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
