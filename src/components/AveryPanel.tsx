"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getAveryController } from "@/napster/avery-client";
import type { SessionState } from "@/napster/avery-session";
import { runMicCheck, type MicCheckResult } from "@/napster/mic-check";

type Readiness = {
  liveSessionsEnabled: boolean;
  apiKeyConfigured: boolean;
  agentConfigured: boolean;
  sessionsCreatedThisProcess: number;
  sessionCap: number;
};

const PHASE_LABEL: Record<SessionState["phase"], string> = {
  idle: "Not connected",
  starting: "Connecting…",
  live: "Live",
  ending: "Ending…",
  error: "Error",
};

export function AveryPanel() {
  const controller = getAveryController();
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  const containerRef = useRef<HTMLDivElement>(null);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [mic, setMic] = useState<MicCheckResult | null>(null);
  const [micChecking, setMicChecking] = useState(false);

  async function testMicrophone() {
    setMicChecking(true);
    try {
      setMic(
        await runMicCheck({
          mediaDevices: navigator.mediaDevices,
          permissions: navigator.permissions,
          isSecureContext: window.isSecureContext,
        }),
      );
    } finally {
      setMicChecking(false);
    }
  }

  // Free, non-billable readiness check. Does NOT create a session.
  useEffect(() => {
    fetch("/api/napster/status", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Readiness>) : null))
      .then(setReadiness)
      .catch(() => setReadiness(null));
  }, [state.phase]);

  // Release mic/WebRTC if the panel unmounts or the tab is closed.
  useEffect(() => {
    const onPageHide = () => void controller.end();
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      void controller.end();
    };
  }, [controller]);

  const busy = state.phase === "starting" || state.phase === "live" || state.phase === "ending";
  const canStart =
    !busy && Boolean(readiness?.liveSessionsEnabled && readiness.apiKeyConfigured && readiness.agentConfigured);

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4" aria-label="Avery session">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Avery</h2>
        <span
          data-testid="session-status"
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            state.phase === "live"
              ? "bg-teal-100 text-teal-800"
              : state.phase === "error"
                ? "bg-red-100 text-red-800"
                : state.phase === "starting" || state.phase === "ending"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-gray-100 text-gray-700"
          }`}
        >
          {PHASE_LABEL[state.phase]}
          {state.sdkStatus && state.phase !== "idle" ? ` · ${state.sdkStatus}` : ""}
        </span>
      </div>

      <div className="relative mb-3 aspect-[4/5] w-full overflow-hidden rounded-md bg-gray-900">
        {/* The SDK owns this element's children; React never renders inside it. */}
        <div ref={containerRef} className="absolute inset-0" data-testid="avatar-container" />
        {state.phase === "idle" || state.phase === "error" ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-xs text-gray-400">
            Avery&apos;s live video appears here after you start a session.
          </span>
        ) : null}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          data-testid="start-session"
          disabled={!canStart}
          onClick={() => containerRef.current && void controller.start(containerRef.current)}
          className="flex-1 rounded bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          {state.phase === "starting" ? "Starting…" : "Start session"}
        </button>
        <button
          type="button"
          data-testid="end-session"
          disabled={state.phase !== "starting" && state.phase !== "live"}
          onClick={() => void controller.end()}
          className="flex-1 rounded border border-gray-300 px-3 py-2 text-sm font-medium hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          End session
        </button>
      </div>

      {state.sdkStatus === "permissionBlocked" || state.sdkStatus === "permissionPending" ? (
        <p className="mt-2 text-xs text-amber-800" role="status">
          {state.sdkStatus === "permissionPending"
            ? "Waiting for microphone permission — answer the browser prompt."
            : "Microphone is blocked. Allow it in the browser's site settings, then press “Check again”."}
        </p>
      ) : null}
      <div className="mt-2">
        <button
          type="button"
          data-testid="test-mic"
          onClick={() => void testMicrophone()}
          disabled={micChecking || state.phase === "live"}
          className="text-xs text-gray-600 underline hover:text-gray-900 disabled:opacity-40"
        >
          {micChecking ? "Testing microphone…" : "Test microphone (free, no session)"}
        </button>
        {mic ? (
          <div
            role="status"
            data-testid="mic-result"
            className={`mt-1 rounded px-2 py-1 text-xs ${mic.ok ? "bg-teal-50 text-teal-800" : "bg-red-50 text-red-800"}`}
          >
            <p className="font-medium">{mic.ok ? "✓ Microphone OK" : `✗ ${mic.errorName}`}</p>
            <p>{mic.advice}</p>
            <p className="mt-0.5 text-[10px] opacity-80">
              site permission: {mic.permissionState} · inputs: {mic.audioInputCount ?? "?"} · secure:{" "}
              {String(mic.secureContext)}
              {mic.errorMessage ? ` · "${mic.errorMessage}"` : ""}
            </p>
          </div>
        ) : null}
      </div>
      {state.error ? (
        <p className="mt-2 text-xs text-red-700" role="alert" data-testid="session-error">
          {state.error}
        </p>
      ) : null}

      <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-gray-500" data-testid="readiness">
        <dt>Live sessions</dt>
        <dd>{readiness ? (readiness.liveSessionsEnabled ? "enabled" : "disabled") : "…"}</dd>
        <dt>Server API key</dt>
        <dd>{readiness ? (readiness.apiKeyConfigured ? "configured" : "missing") : "…"}</dd>
        <dt>Omniagent</dt>
        <dd>{readiness ? (readiness.agentConfigured ? "configured" : "not created") : "…"}</dd>
        <dt>Sessions (this server)</dt>
        <dd>{readiness ? `${readiness.sessionsCreatedThisProcess} / ${readiness.sessionCap}` : "…"}</dd>
      </dl>

      {state.events.length ? (
        <details className="mt-3 text-[11px] text-gray-600">
          <summary className="cursor-pointer">Session events ({state.events.length})</summary>
          <ol className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
            {state.events.map((e, i) => (
              <li key={`${e.at}-${i}`}>
                <time className="text-gray-400">{e.at.slice(11, 19)}</time> {e.label}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </section>
  );
}
