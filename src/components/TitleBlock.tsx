import type { ReactNode } from "react";
import type { Inspection, Property } from "@/domain/types";

export type SaveStatus = "local" | "saving" | "saved" | "failed";

const SAVE: Record<SaveStatus, { label: string; dot: string; text: string }> = {
  local: { label: "Kept in this tab", dot: "bg-draft", text: "text-pencil" },
  saving: { label: "Saving…", dot: "bg-mint animate-pulse", text: "text-pencil" },
  saved: { label: "Saved", dot: "bg-stamp", text: "text-pencil" },
  failed: { label: "Not saved: server unreachable", dot: "bg-redline", text: "text-redline" },
};

/** SiteScribe's mark: a plan with one room marked, in forest and mint. */
export function SiteScribeMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect width="32" height="32" rx="8" fill="#102825" />
      <path d="M8 8h16v16H8zM8 17h8V8M16 17v7" fill="none" stroke="#f7f8f5" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="17.5" y="9.5" width="5" height="5" rx="1" fill="#77ddc4" />
    </svg>
  );
}

/**
 * The application bar (D-063): brand, where you are (property, unit, inspection), whether your changes are saved,
 * the revision, and the account menu. The save state is real: "Saving…" while an operation is in flight,
 * "Saved" once the server has confirmed it (the screen only changes after that), "Kept in this tab" in local mode.
 */
export function TitleBlock({
  property,
  inspection,
  account,
  save,
}: {
  property: Property;
  inspection: Inspection;
  account?: ReactNode;
  save: SaveStatus;
}) {
  const type = inspection.type === "move_in" ? "Move-in" : "Move-out";
  const unit = property.addressLabel.replace(/^Fictional demo property\s*—\s*/, "");
  const s = SAVE[save];

  return (
    <header className="no-print border-b border-draft bg-sheet">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 sm:px-6">
        <div className="flex shrink-0 items-center gap-2.5">
          <SiteScribeMark />
          <h1 className="font-drafted text-[17px] font-bold">SiteScribe</h1>
        </div>
        <span className="hidden h-6 w-px bg-draft sm:block" aria-hidden="true" />
        <nav aria-label="Inspection" className="min-w-0 flex-1">
          <ol className="flex min-w-0 items-center gap-1.5 text-sm">
            <li className="truncate font-semibold text-graphite">{property.name}</li>
            <li aria-hidden="true" className="text-draft">/</li>
            <li className="shrink-0 text-pencil">{unit}</li>
            <li aria-hidden="true" className="hidden text-draft md:block">/</li>
            <li className="hidden shrink-0 text-pencil md:block">{type} inspection</li>
          </ol>
        </nav>
        <p className="hidden shrink-0 items-center gap-1.5 text-xs sm:flex" role="status" aria-live="polite" data-testid="save-status" data-save={save}>
          <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
          <span className={s.text}>{s.label}</span>
        </p>
        <p className="hidden shrink-0 rounded-md border border-draft px-1.5 py-0.5 font-mono text-[11px] text-pencil lg:block" title="Revision: goes up with every saved change">
          Rev. {inspection.version}
        </p>
        {account ? <div className="shrink-0">{account}</div> : null}
      </div>
    </header>
  );
}
