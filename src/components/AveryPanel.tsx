"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AVERY_COMPANION } from "@/agent/avery";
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
    <section className="overflow-hidden rounded-lg border border-draft bg-sheet" aria-label="Avery session">
      <div className="avery-stage relative aspect-[4/3] w-full overflow-hidden bg-graphite lg:aspect-[4/5]">
        {state.phase === "idle" || state.phase === "error" ? (
          <>
            {/* Before a session: the companion's idle loop (still photo if reduced motion is on). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={AVERY_COMPANION.photoUrl} alt="" aria-hidden="true" className="avery-frame absolute inset-0 h-full w-full object-cover" />
            <video
              src={AVERY_COMPANION.idleLoopUrl}
              poster={AVERY_COMPANION.photoUrl}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden="true"
              className="avery-frame absolute inset-0 h-full w-full object-cover motion-reduce:hidden"
              data-testid="avery-idle-loop"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-graphite via-graphite/60 to-transparent" />
          </>
        ) : null}
        {/* The SDK owns this element's children; React never renders inside it. */}
        <div ref={containerRef} className="absolute inset-0" data-testid="avatar-container" />
        {state.phase === "idle" || state.phase === "error" ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-end p-5 text-vellum">
            <p className="font-drafted text-3xl font-bold leading-none">Avery</p>
            <p className="mt-2 max-w-[28ch] text-sm text-draft">
              Your inspection partner. Talk through each room; she records what you report.
            </p>
          </div>
        ) : null}
        <span
          data-testid="session-status"
          className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-semibold ${
            state.phase === "live"
              ? "bg-stamp text-white"
              : state.phase === "error"
                ? "bg-redline text-white"
                : state.phase === "starting" || state.phase === "ending"
                  ? "bg-vellum text-graphite"
                  : "bg-graphite/70 text-vellum ring-1 ring-draft/40"
          }`}
        >
          {PHASE_LABEL[state.phase]}
          {state.sdkStatus && state.phase !== "idle" && state.phase !== "live" ? `, ${state.sdkStatus}` : ""}
        </span>
      </div>
      <div className="p-4">

      <div className="flex gap-2">
        <button
          type="button"
          data-testid="start-session"
          disabled={!canStart}
          onClick={() => containerRef.current && void controller.start(containerRef.current)}
          className="flex-1 rounded-md bg-ink px-3 py-2.5 text-sm font-semibold text-white hover:bg-ink/90 disabled:cursor-not-allowed disabled:bg-draft"
        >
          {state.phase === "starting" ? "Starting…" : "Start session"}
        </button>
        <button
          type="button"
          data-testid="end-session"
          disabled={state.phase !== "starting" && state.phase !== "live"}
          onClick={() => void controller.end()}
          className="flex-1 rounded-md border border-graphite px-3 py-2.5 text-sm font-semibold hover:bg-vellum disabled:cursor-not-allowed disabled:opacity-40"
        >
          End session
        </button>
      </div>

      {state.sdkStatus === "permissionBlocked" || state.sdkStatus === "permissionPending" ? (
        <p className="mt-2 text-xs text-graphite" role="status">
          {state.sdkStatus === "permissionPending"
            ? "Waiting for microphone permission. Answer the browser prompt."
            : "Microphone is blocked. Allow it in the browser's site settings, then press “Check again”."}
        </p>
      ) : null}
      <div className="mt-2">
        <button
          type="button"
          data-testid="test-mic"
          onClick={() => void testMicrophone()}
          disabled={micChecking || state.phase === "live"}
          className="text-xs text-pencil underline hover:text-graphite disabled:opacity-40"
        >
          {micChecking ? "Testing microphone…" : "Test microphone (free, no session)"}
        </button>
        {mic ? (
          <div
            role="status"
            data-testid="mic-result"
            className={`mt-1 rounded-md px-2 py-1 text-xs ${mic.ok ? "bg-stamp-wash text-stamp" : "bg-redline-wash text-redline"}`}
          >
            <p className="font-semibold">{mic.ok ? "✓ Microphone OK" : `✗ ${mic.errorName}`}</p>
            <p>{mic.advice}</p>
            <p className="mt-0.5 text-[10px] opacity-80">
              Site permission: {mic.permissionState}. Inputs: {mic.audioInputCount ?? "?"}. Secure: {String(mic.secureContext)}.
              {mic.errorMessage ? ` "${mic.errorMessage}"` : ""}
            </p>
          </div>
        ) : null}
      </div>
      {state.error ? (
        <p className="mt-2 text-xs text-redline" role="alert" data-testid="session-error">
          {state.error}
        </p>
      ) : null}

      <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-pencil" data-testid="readiness">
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
        <details className="mt-3 text-[11px] text-pencil">
          <summary className="cursor-pointer">Session events ({state.events.length})</summary>
          <ol className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
            {state.events.map((e, i) => (
              <li key={`${e.at}-${i}`}>
                <time className="tabular-nums">{e.at.slice(11, 19)}</time> {e.label}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      </div>
    </section>
  );
}
