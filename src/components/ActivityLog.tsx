"use client";

import type { ActivityEntry } from "@/domain/store";

export function ActivityLog({ entries }: { entries: ActivityEntry[] }) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">Tool &amp; operation activity</h2>
      <p className="mb-2 text-xs text-gray-500">
        Every operation, manual or agent, runs through the same inspection engine.
      </p>
      {entries.length === 0 ? (
        <p className="text-sm text-gray-500">No operations yet.</p>
      ) : (
        <ol className="max-h-80 space-y-1 overflow-y-auto text-xs" data-testid="activity-log">
          {entries.map((e) => (
            <li key={e.id} className="rounded bg-gray-50 px-2 py-1" data-testid="activity-entry">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded px-1.5 py-0.5 font-medium ${
                    e.channel === "agent-tool" ? "bg-violet-100 text-violet-800" : "bg-sky-100 text-sky-800"
                  }`}
                >
                  {e.channel === "agent-tool" ? "Avery tool" : "Manual"}
                </span>
                <code>{e.operation}</code>
                <span className={e.ok ? "text-teal-700" : "text-red-700"}>{e.ok ? "ok" : "rejected"}</span>
                <time className="ml-auto text-gray-400">{e.at.slice(11, 19)}</time>
              </div>
              <p className="mt-0.5 text-gray-600">{e.message}</p>
              {e.operation !== "getState" ? (
                <p className="mt-0.5 truncate font-mono text-[10px] text-gray-400">{safeJson(e.args)}</p>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return "[unserializable]";
  }
}
