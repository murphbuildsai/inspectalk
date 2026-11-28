"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { InspectionStatus } from "@/domain/types";
import { getAveryController } from "@/napster/avery-client";

/** First-run guidance (D-049): what to say, matched to where the inspection is. */
const SUGGESTIONS: Record<"open" | "locked", string[]> = {
  open: [
    "Let's start with the kitchen.",
    "The faucet is leaking. It's moderate.",
    "The cabinets and countertops are fine.",
    "What does moderate mean?",
    "I'm finished. Mark it ready for review.",
  ],
  locked: ["Summarize the report.", "What still needs a person to do?", "What does major mean?"],
};

/**
 * Live captions from the Napster Web SDK's message_received events: what the inspector
 * said, what Avery is saying (streamed), and every tool Avery calls with its outcome.
 */
export function CaptionsPanel({ inspectionStatus }: { inspectionStatus: InspectionStatus }) {
  const controller = getAveryController();
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  const captions = state.captions ?? [];
  const listRef = useRef<HTMLOListElement>(null);
  const locked = inspectionStatus === "ready_for_review" || inspectionStatus === "approved";

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [captions]);

  return (
    <section className="rounded-xl border border-draft bg-sheet shadow-panel p-4" aria-label="Live captions" data-testid="captions">
      <h2 className="font-drafted mb-2 text-base font-semibold">Conversation</h2>
      {captions.length === 0 ? (
        <div data-testid="try-saying">
          <p className="text-sm text-pencil">
            {state.phase === "live"
              ? "Avery is listening. Try saying:"
              : locked
                ? "Start a session and ask Avery about the report:"
                : "Start a session, then talk the way you'd walk the unit. Try:"}
          </p>
          <ul className="mt-2 space-y-1.5">
            {SUGGESTIONS[locked ? "locked" : "open"].map((line) => (
              <li key={line} className="border-l-2 border-ink/40 pl-2.5 text-sm text-graphite">
                &ldquo;{line}&rdquo;
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-pencil">Her words, yours and every change she makes appear here.</p>
        </div>
      ) : (
        <ol ref={listRef} className="max-h-72 space-y-2 overflow-y-auto pr-1 text-sm" aria-live="polite">
          {captions.map((c) =>
            c.kind === "tool" ? (
              <li key={c.key} className="flex items-center gap-2 text-xs" data-testid="caption-tool">
                <span
                  aria-hidden="true"
                  className={`inline-block h-2 w-2 rounded-full ${
                    c.status === "failed" ? "bg-redline" : c.status === "ok" ? "bg-stamp" : "animate-pulse bg-ink"
                  }`}
                />
                <span className="text-pencil">
                  Avery: <span className="font-medium text-graphite">{c.label}</span>
                  {c.status === "failed" ? " (rejected)" : ""}
                </span>
              </li>
            ) : (
              <li key={c.key} className={c.kind === "user" ? "pl-6" : ""}>
                <p className="text-[11px] text-pencil">{c.kind === "user" ? "You" : "Avery"}</p>
                <p className={c.kind === "user" ? "text-graphite" : `text-ink ${c.final ? "" : "opacity-70"}`}>{c.text}</p>
              </li>
            ),
          )}
        </ol>
      )}
    </section>
  );
}
