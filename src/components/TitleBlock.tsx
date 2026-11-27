import type { ReactNode } from "react";
import type { Inspection, Property } from "@/domain/types";

/**
 * Header styled as a drawing sheet's title block: each cell holds a real field
 * (project, sheet, inspection, revision), so the structure carries information.
 * `account` (the account menu) sits at the right end; it pops out, so the header itself never clips.
 */
export function TitleBlock({ property, inspection, account }: { property: Property; inspection: Inspection; account?: ReactNode }) {
  const type = inspection.type === "move_in" ? "Move-in" : "Move-out";
  const cells: { label: string; value: string }[] = [
    { label: "Property", value: property.name },
    { label: "Unit", value: property.addressLabel.replace(/^Fictional demo property\s*—\s*/, "") },
    { label: "Inspection", value: `${type} condition report` },
    { label: "Revision", value: `v${inspection.version}` },
  ];

  return (
    <header className="no-print rounded-lg border-2 border-graphite bg-sheet">
      {/* Phone/tablet: brand + account on top, fields below · desktop: brand | fields | account in one row. */}
      <div className="flex flex-wrap lg:flex-nowrap">
        <div className="order-1 flex min-w-0 flex-1 items-center gap-3 px-4 py-3 lg:w-[250px] lg:flex-none lg:border-r lg:border-draft">
          <svg viewBox="0 0 32 32" aria-hidden="true" className="h-8 w-8 shrink-0">
            <rect x="3" y="3" width="26" height="26" rx="2" fill="none" stroke="#1f2428" strokeWidth="2.5" />
            <path d="M3 16h12V3M15 16v13" fill="none" stroke="#1f2428" strokeWidth="2" />
            <path d="M19 21c2-4 5-4 7-1" fill="none" stroke="#c8372d" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          <div className="min-w-0">
            <h1 className="font-drafted text-2xl font-bold leading-none tracking-tight">SiteScribe</h1>
            <p className="mt-1 text-xs text-pencil">Inspect by conversation</p>
          </div>
        </div>
        {account ? <div className="order-2 flex items-center px-3 py-2 lg:order-3 lg:border-l lg:border-draft">{account}</div> : null}
        <dl className="order-3 grid basis-full grid-cols-2 gap-px overflow-hidden rounded-b-[6px] border-t border-draft bg-draft md:grid-cols-4 lg:order-2 lg:flex-1 lg:basis-auto lg:rounded-none lg:border-t-0">
          {cells.map((c) => (
            <div key={c.label} className="min-w-0 bg-sheet px-3 py-2">
              <dt className="text-[11px] text-pencil">{c.label}</dt>
              <dd className="font-drafted text-sm font-semibold leading-snug break-words">{c.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </header>
  );
}
