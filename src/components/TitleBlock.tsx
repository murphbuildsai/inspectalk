import type { Inspection, Property } from "@/domain/types";

/**
 * Header styled as a drawing sheet's title block: each cell holds a real field
 * (project, sheet, inspection, status), so the structure carries information.
 */
export function TitleBlock({ property, inspection }: { property: Property; inspection: Inspection }) {
  const type = inspection.type === "move_in" ? "Move-in" : "Move-out";
  const cells: { label: string; value: string; testId?: string }[] = [
    { label: "Property", value: property.name },
    { label: "Unit", value: property.addressLabel.replace(/^Fictional demo property\s*—\s*/, "") },
    { label: "Inspection", value: `${type} condition report` },
    { label: "Revision", value: `v${inspection.version}` },
  ];

  return (
    <header className="no-print overflow-hidden rounded-lg border-2 border-graphite bg-sheet">
      {/* Phone: 2 columns · tablet: name row + 4 fields · desktop: one row. Hairlines come from the 1px gap. */}
      <div className="grid grid-cols-2 gap-px bg-draft md:grid-cols-4 lg:grid-cols-[minmax(220px,1.4fr)_repeat(4,minmax(0,1fr))]">
        <div className="col-span-2 flex items-center gap-3 bg-sheet px-4 py-3 md:col-span-4 lg:col-span-1">
          <svg viewBox="0 0 32 32" aria-hidden="true" className="h-8 w-8 shrink-0">
            <rect x="3" y="3" width="26" height="26" rx="2" fill="none" stroke="#1f2428" strokeWidth="2.5" />
            <path d="M3 16h12V3M15 16v13" fill="none" stroke="#1f2428" strokeWidth="2" />
            <path d="M19 21c2-4 5-4 7-1" fill="none" stroke="#c8372d" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          <div>
            <h1 className="font-drafted text-2xl font-bold leading-none tracking-tight">SiteScribe</h1>
            <p className="mt-1 text-xs text-pencil">Inspect by conversation</p>
          </div>
        </div>
        {cells.map((c) => (
          <div key={c.label} className="min-w-0 bg-sheet px-3 py-2">
            <p className="text-[11px] text-pencil">{c.label}</p>
            <p className="font-drafted text-sm font-semibold leading-snug break-words">{c.value}</p>
          </div>
        ))}
      </div>
    </header>
  );
}
