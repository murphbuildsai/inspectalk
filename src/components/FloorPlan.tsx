"use client";

import { getProgress } from "@/domain/operations";
import type { Inspection, Property, RoomId } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";

/**
 * Westbrook Residence (fictional) drawn as a plan sheet. Rooms with open findings get a
 * redline revision cloud, the drafting convention for "changed / needs attention";
 * complete rooms get a stamp-green check; the active room is washed in ink blue.
 * Clicking a room selects it through the SAME engine path as Avery's tool.
 */
// Only Westbrook's four drawn rooms have a shape; rooms added during an inspection are listed under the plan.
const ROOMS: Partial<Record<RoomId, { x: number; y: number; w: number; h: number; door: [number, number, number, number] }>> = {
  "living-room": { x: 30, y: 30, w: 300, h: 210, door: [180, 240, 230, 240] },
  kitchen: { x: 330, y: 30, w: 220, h: 130, door: [330, 90, 330, 130] },
  bathroom: { x: 330, y: 160, w: 220, h: 80, door: [380, 240, 420, 240] },
  bedroom: { x: 30, y: 240, w: 520, h: 140, door: [480, 240, 530, 240] },
};

/** Scalloped revision-cloud path around a rectangle. */
function cloudPath(x: number, y: number, w: number, h: number, r = 9) {
  const pad = 6;
  const L = x - pad, T = y - pad, R = x + w + pad, B = y + h + pad;
  const seg = (len: number) => Math.max(2, Math.round(len / (r * 2)));
  let d = `M ${L} ${T}`;
  const edge = (x1: number, y1: number, x2: number, y2: number) => {
    const n = seg(Math.hypot(x2 - x1, y2 - y1));
    for (let i = 1; i <= n; i++) {
      const px = x1 + ((x2 - x1) * i) / n;
      const py = y1 + ((y2 - y1) * i) / n;
      d += ` A ${r} ${r} 0 0 1 ${px.toFixed(1)} ${py.toFixed(1)}`;
    }
  };
  edge(L, T, R, T);
  edge(R, T, R, B);
  edge(R, B, L, B);
  edge(L, B, L, T);
  return `${d} Z`;
}

export function FloorPlan({ property, inspection }: { property: Property; inspection: Inspection }) {
  const progress = getProgress(inspection, property);
  const locked = inspection.status === "ready_for_review" || inspection.status === "approved";
  const select = (roomId: RoomId) => !locked && void inspectionService.selectRoom({ roomId }, "inspector", "manual-ui");

  return (
    <section className="rounded-xl border border-draft bg-sheet shadow-panel p-4" aria-label="Floor plan">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="font-drafted text-base font-semibold">Plan</h2>
        <p className="text-[11px] text-pencil">Not to scale</p>
      </div>
      <svg viewBox="0 0 580 410" className="w-full" role="group" aria-label="Westbrook Residence floor plan" data-testid="floor-plan">
        <defs>
          <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#eef2ef" strokeWidth="0.75" />
          </pattern>
        </defs>
        <rect x="0" y="0" width="580" height="410" fill="url(#grid)" />

        {property.rooms.map((room) => {
          const b = ROOMS[room.id];
          if (!b) return null;
          const rp = progress.rooms.find((r) => r.roomId === room.id)!;
          const open = inspection.findings.filter((f) => f.roomId === room.id && f.status === "active").length;
          const active = inspection.activeRoomId === room.id;
          return (
            <g
              key={room.id}
              role="button"
              tabIndex={locked ? -1 : 0}
              aria-pressed={active}
              aria-label={`${room.name}: ${rp.resolved} of ${rp.total} items resolved, ${open} open findings${active ? ", active" : ""}`}
              data-testid={`plan-${room.id}`}
              className={`${locked ? "cursor-not-allowed" : "cursor-pointer"} outline-none [&:focus-visible>rect]:stroke-ink`}
              onClick={() => select(room.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  select(room.id);
                }
              }}
            >
              <rect
                x={b.x}
                y={b.y}
                width={b.w}
                height={b.h}
                fill={active ? "#e3f3f0" : "#ffffff"}
                stroke="#172421"
                strokeWidth="3"
                className="plan-room-fill"
              />
              {active ? (
                <>
                  <rect x={b.x + 5} y={b.y + 5} width={b.w - 10} height={b.h - 10} rx="3" fill="none" stroke="#14766e" strokeWidth="2" />
                  {/* Replays when the active room changes (Avery's tool or a tap). */}
                  <rect key={inspection.activeRoomId} x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#77ddc4" className="plan-pulse" aria-hidden="true" />
                </>
              ) : null}
              {/* door opening (schematic) */}
              <line x1={b.door[0]} y1={b.door[1]} x2={b.door[2]} y2={b.door[3]} stroke={active ? "#e3f3f0" : "#ffffff"} strokeWidth="6" className="plan-room-fill" />
              <text x={b.x + 16} y={b.y + 30} fontSize="16" fontWeight="700" fill="#172421" className="plan-name" style={{ fontFamily: "var(--font-display)" }}>
                {room.name}
              </text>
              <text x={b.x + 16} y={b.y + 49} fontSize="11.5" fill="#586863" className="plan-meta">
                {rp.resolved} of {rp.total} items checked
              </text>
              {/* progress ticks: one per checklist item */}
              {room.checklist.map((item, i) => {
                const status = inspection.rooms.find((r) => r.roomId === room.id)?.checklist.find((c) => c.itemId === item.id)?.status;
                return (
                  <rect
                    key={item.id}
                    x={b.x + 16 + i * 16}
                    y={b.y + 60}
                    width="11"
                    height="5"
                    rx="1"
                    fill={status === "satisfactory" ? "#2a7d47" : status === "attention" ? "#c23a2b" : "#dbe2de"}
                  />
                );
              })}
              {rp.complete ? (
                <g transform={`translate(${b.x + b.w - 34} ${b.y + 14})`} aria-hidden="true">
                  <circle cx="10" cy="10" r="10" fill="#2a7d47" />
                  <path d="M5.5 10.5l3 3L14.5 7" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </g>
              ) : null}
              {open ? (
                <>
                  <path d={cloudPath(b.x, b.y, b.w, b.h)} fill="none" stroke="#c23a2b" strokeWidth="1.75" />
                  <g transform={`translate(${b.x + b.w - 30} ${b.y + b.h - 30})`}>
                    <path d="M0 22 L12 0 L24 22 Z" fill="#c23a2b" />
                    <text x="12" y="19" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">
                      {open}
                    </text>
                  </g>
                </>
              ) : null}
            </g>
          );
        })}
        {/* Exterior wall drawn last, heavier than the partitions. */}
        <rect x="30" y="30" width="520" height="350" fill="none" stroke="#172421" strokeWidth="7" pointerEvents="none" />
      </svg>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-pencil" aria-label="Plan legend">
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border-2 border-ink bg-ink-wash" aria-hidden="true" />
          Active room
        </li>
        <li className="flex items-center gap-1.5">
          <svg viewBox="0 0 14 14" className="h-3 w-3" aria-hidden="true">
            <path d="M1 13L7 1l6 12z" fill="#c23a2b" />
          </svg>
          Open findings (redline cloud)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="grid h-3 w-3 place-items-center rounded-full bg-stamp" aria-hidden="true" />
          Every item checked
        </li>
        <li className="ml-auto">Tap a room to work in it</li>
      </ul>
      {property.rooms.some((r) => !ROOMS[r.id]) ? (
        <p className="mt-1 text-[11px] text-pencil" data-testid="plan-added-rooms">
          Added during this inspection (not drawn):{" "}
          <span className="font-medium text-graphite">{property.rooms.filter((r) => !ROOMS[r.id]).map((r) => r.name).join(", ")}</span>
        </p>
      ) : null}
    </section>
  );
}
