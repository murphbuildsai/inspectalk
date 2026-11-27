"use client";

import type { Inspection, Property, Severity } from "@/domain/types";

const SEVERITY_STYLE: Record<Severity, string> = {
  cosmetic: "bg-gray-100 text-gray-700",
  minor: "bg-yellow-100 text-yellow-800",
  moderate: "bg-orange-100 text-orange-800",
  major: "bg-red-100 text-red-800",
};

export function FindingsList({ property, inspection }: { property: Property; inspection: Inspection }) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Current findings ({inspection.findings.length})
      </h2>
      {inspection.findings.length === 0 ? (
        <p className="text-sm text-gray-500">No findings recorded yet.</p>
      ) : (
        <ul className="divide-y divide-gray-100" data-testid="findings-list">
          {[...inspection.findings].reverse().map((f) => {
            const room = property.rooms.find((r) => r.id === f.roomId);
            const item = room?.checklist.find((c) => c.id === f.checklistItemId);
            return (
              <li key={f.id} className="py-2 text-sm" data-testid="finding">
                <div className="flex items-center gap-2">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${SEVERITY_STYLE[f.severity]}`}>
                    {f.severity}
                  </span>
                  <span className="font-medium">{f.description}</span>
                </div>
                <p className="mt-0.5 text-xs text-gray-500">
                  {f.id} · {room?.name}
                  {item ? ` · ${item.label}` : ""} · reported by inspector · recorded via{" "}
                  {f.recordedBy === "avery" ? "Avery (tool call)" : "manual control"}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
