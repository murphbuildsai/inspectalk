"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { getAveryController } from "@/napster/avery-client";

/**
 * Live captions from the Napster Web SDK's message_received events: what the inspector
 * said, what Avery is saying (streamed), and every tool Avery calls with its outcome.
 */
export function CaptionsPanel() {
  const controller = getAveryController();
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  const captions = state.captions ?? [];
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [captions]);

  return (
    <section className="rounded-lg border border-draft bg-sheet p-4" aria-label="Live captions" data-testid="captions">
      <h2 className="font-drafted mb-2 text-base font-semibold">Conversation</h2>
      {captions.length === 0 ? (
        <p className="text-sm text-pencil">
          {state.phase === "live" ? "Listening. Say “Let's start with the kitchen.”" : "Captions appear here once you start a session."}
        </p>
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
