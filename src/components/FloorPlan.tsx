"use client";

import { getProgress } from "@/domain/operations";
import type { Inspection, Property, RoomId } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";

/**
 * Schematic floor plan of Westbrook Residence (fictional). Each room shows checklist
 * progress and open findings; clicking a room selects it through the SAME engine path
 * as the room tabs and Avery's inspection_select_room tool.
 */
const LAYOUT: Record<RoomId, { x: number; y: number; w: number; h: number }> = {
  "living-room": { x: 10, y: 10, w: 230, h: 170 },
  kitchen: { x: 250, y: 10, w: 140, h: 100 },
  bathroom: { x: 250, y: 120, w: 140, h: 60 },
  bedroom: { x: 10, y: 190, w: 380, h: 100 },
};

export function FloorPlan({ property, inspection }: { property: Property; inspection: Inspection }) {
  const progress = getProgress(inspection, property);
  const locked = inspection.status === "ready_for_review" || inspection.status === "approved";

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4" aria-label="Floor plan">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">Floor plan</h2>
      <svg viewBox="0 0 400 300" className="w-full max-w-xl" role="group" aria-label="Westbrook Residence floor plan" data-testid="floor-plan">
        <rect x="4" y="4" width="392" height="292" rx="6" fill="#f9fafb" stroke="#d1d5db" strokeWidth="2" />
        {property.rooms.map((room) => {
          const box = LAYOUT[room.id];
          const rp = progress.rooms.find((r) => r.roomId === room.id)!;
          const open = inspection.findings.filter((f) => f.roomId === room.id && f.status === "active").length;
          const active = inspection.activeRoomId === room.id;
          const fill = rp.complete ? (open ? "#fef3c7" : "#ccfbf1") : rp.resolved > 0 ? "#f0fdfa" : "#ffffff";
          const stroke = active ? "#0f766e" : open ? "#d97706" : "#9ca3af";
          return (
            <g
              key={room.id}
              role="button"
              tabIndex={locked ? -1 : 0}
              aria-pressed={active}
              aria-label={`${room.name}: ${rp.resolved} of ${rp.total} items resolved, ${open} open findings${active ? ", active" : ""}`}
              data-testid={`plan-${room.id}`}
              className={locked ? "cursor-not-allowed" : "cursor-pointer"}
              onClick={() => !locked && void inspectionService.selectRoom({ roomId: room.id }, "inspector", "manual-ui")}
              onKeyDown={(e) => {
                if (!locked && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  void inspectionService.selectRoom({ roomId: room.id }, "inspector", "manual-ui");
                }
              }}
            >
              <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="4" fill={fill} stroke={stroke} strokeWidth={active ? 4 : 2} />
              <text x={box.x + 10} y={box.y + 22} fontSize="14" fontWeight="600" fill="#111827">
                {room.name}
              </text>
              <text x={box.x + 10} y={box.y + 40} fontSize="11" fill="#4b5563">
                {rp.resolved}/{rp.total} items{rp.complete ? " ✓" : ""}
              </text>
              {open ? (
                <text x={box.x + 10} y={box.y + 56} fontSize="11" fill="#b45309">
                  {open} open finding{open === 1 ? "" : "s"}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <p className="mt-1 text-[11px] text-gray-500">
        Teal = complete · amber outline = open findings · thick border = active room. Click a room to select it.
      </p>
    </section>
  );
}
