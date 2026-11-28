"use client";

import type { ActivityEntry } from "@/domain/store";

const CHANNEL: Record<ActivityEntry["channel"], { label: string; tone: string }> = {
  "agent-tool": { label: "Avery tool", tone: "bg-ink-wash text-ink" },
  "manual-ui": { label: "Manual", tone: "bg-draft-soft text-graphite" },
  sync: { label: "Synced", tone: "bg-stamp-wash text-stamp" },
};

/** Every operation (Avery or manual) runs through the same engine; this is its log. */
export function ActivityLog({ entries, toolNames = [] }: { entries: ActivityEntry[]; toolNames?: string[] }) {
  return (
    <section className="rounded-xl border border-draft bg-sheet shadow-panel p-4">
      <h2 className="font-drafted text-base font-semibold">Activity</h2>
      <p className="mb-2 text-xs text-pencil">Avery and the manual controls use the same inspection engine.</p>

      {entries.length === 0 ? (
        <p className="text-sm text-pencil">Nothing yet.</p>
      ) : (
        <ol className="max-h-72 space-y-1.5 overflow-y-auto pr-1 text-xs" data-testid="activity-log">
          {entries.map((e) => (
            <li key={e.id} className="border-l-2 border-draft pl-2" data-testid="activity-entry">
              <div className="flex items-center gap-2">
                <span className={`rounded px-1.5 py-0.5 font-medium ${CHANNEL[e.channel].tone}`}>{CHANNEL[e.channel].label}</span>
                <span className="font-medium">{e.operation}</span>
                <span className={e.ok ? "text-stamp" : "font-semibold text-redline"}>{e.ok ? "ok" : "rejected"}</span>
                <time className="ml-auto tabular-nums text-pencil">{e.at.slice(11, 19)}</time>
              </div>
              <p className="mt-0.5 text-pencil">{e.message}</p>
            </li>
          ))}
        </ol>
      )}

      <details className="mt-3 text-xs text-pencil">
        <summary className="tap inline-flex cursor-pointer select-none items-center lg:list-item">What Avery can do ({toolNames.length} tools)</summary>
        <p className="mt-1 leading-relaxed" data-testid="edge-mcp-tools">
          {toolNames.length ? toolNames.join(", ") : "Registering…"}. She can't approve reports, reopen locked inspections or
          delete anything.
        </p>
      </details>
    </section>
  );
}
