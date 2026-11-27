"use client";

import type { Inspection, Property } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";

export function RoomSelector({ property, inspection }: { property: Property; inspection: Inspection }) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Rooms</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Rooms">
        {property.rooms.map((room) => {
          const active = inspection.activeRoomId === room.id;
          const count = inspection.findings.filter((f) => f.roomId === room.id).length;
          return (
            <button
              key={room.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`room-${room.id}`}
              onClick={() => void inspectionService.selectRoom({ roomId: room.id }, "inspector", "manual-ui")}
              className={`rounded-md border px-3 py-2 text-left text-sm transition ${
                active
                  ? "border-teal-600 bg-teal-50 font-semibold text-teal-900 ring-2 ring-teal-600"
                  : "border-gray-200 hover:bg-gray-50"
              }`}
            >
              {room.name}
              <span className="block text-xs font-normal text-gray-500">
                {count} finding{count === 1 ? "" : "s"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
