"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AVERY_COMPANION } from "@/agent/avery";
import { getAveryController } from "@/napster/avery-client";
import type { SessionState } from "@/napster/avery-session";
import { runMicCheck, type MicCheckResult } from "@/napster/mic-check";
import { describeAllowance, type VoiceAllowance } from "./voice-allowance";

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
  const [allowance, setAllowance] = useState<VoiceAllowance | null>(null);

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

  // The user's voice allowance (D-071). Free database read; refreshed when a session starts or ends.
  useEffect(() => {
    if (state.phase === "starting" || state.phase === "ending") return;
    fetch("/api/napster/allowance", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ allowance: VoiceAllowance | null }>) : null))
      .then((body) => setAllowance(body?.allowance ?? null))
      .catch(() => setAllowance(null));
  }, [state.phase]);
  const allowanceLine = allowance ? describeAllowance(allowance) : null;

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
    !busy &&
    !allowanceLine?.blocked &&
    Boolean(readiness?.liveSessionsEnabled && readiness.apiKeyConfigured && readiness.agentConfigured);

  // Phones: dock the stage into a bottom bar once the panel scrolls out of view during a session (D-046).
  const slotRef = useRef<HTMLDivElement>(null);
  const [slotVisible, setSlotVisible] = useState(true);
  useEffect(() => {
    const slot = slotRef.current;
    if (!slot || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setSlotVisible((entry?.intersectionRatio ?? 1) > 0.25), {
      threshold: [0, 0.25, 0.5, 1],
    });
    observer.observe(slot);
    return () => observer.disconnect();
  }, []);
  const docked = busy && !slotVisible;
  const lastLine = [...(state.captions ?? [])].reverse().find((c) => c.kind !== "tool");

  return (
    <section className="overflow-hidden rounded-xl border border-draft bg-sheet shadow-panel" aria-label="Avery session">
      {/* The slot keeps the panel's shape while the stage itself docks (same element: video keeps playing). */}
      <div ref={slotRef} className="relative aspect-square w-full bg-forest lg:aspect-[4/5]">
      <div className={`avery-stage absolute inset-0 overflow-hidden bg-forest ${docked ? "avery-docked" : ""}`}>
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
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-forest via-forest/55 to-transparent" />
          </>
        ) : null}
        {/* The SDK owns this element's children; React never renders inside it. */}
        <div ref={containerRef} className="absolute inset-0" data-testid="avatar-container" />
        {state.phase === "idle" || state.phase === "error" ? (
          <div className="avery-stage-overlay pointer-events-none absolute inset-0 flex flex-col justify-end p-5 text-vellum">
            <p className="font-drafted text-3xl font-bold leading-none">Avery</p>
            <p className="mt-2 max-w-[28ch] text-sm text-draft">
              Your inspection partner. Talk through each room; she records what you report.
            </p>
          </div>
        ) : null}
        <span
          data-testid="session-status"
          className={`avery-stage-overlay absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold backdrop-blur ${
            state.phase === "live"
              ? "bg-mint text-forest"
              : state.phase === "error"
                ? "bg-redline text-white"
                : state.phase === "starting" || state.phase === "ending"
                  ? "bg-vellum/90 text-graphite"
                  : "bg-forest/70 text-vellum ring-1 ring-mint/30"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${
              state.phase === "live" ? "bg-forest" : state.phase === "error" ? "bg-white" : state.phase === "idle" ? "bg-draft" : "animate-pulse bg-ink"
            }`}
          />
          {PHASE_LABEL[state.phase]}
          {state.sdkStatus && state.phase !== "idle" && state.phase !== "live" ? `, ${state.sdkStatus}` : ""}
        </span>
      </div>
      </div>

      {docked ? (
        <div
          className="fixed inset-x-0 bottom-0 z-40 flex h-[108px] items-center gap-3 border-t border-draft bg-sheet/95 pl-[108px] pr-3 shadow-[0_-4px_16px_rgb(31_36_40/0.12)] backdrop-blur md:hidden"
          data-testid="avery-dock"
        >
          <div className="min-w-0 flex-1" aria-live="polite">
            <p className="text-[11px] text-pencil">
              <span className={`mr-1 inline-block h-2 w-2 rounded-full ${state.phase === "live" ? "bg-stamp" : "bg-draft"}`} aria-hidden="true" />
              {lastLine ? (lastLine.kind === "user" ? "You" : "Avery") : `Avery · ${PHASE_LABEL[state.phase]}`}
            </p>
            <p className={`line-clamp-2 text-sm ${lastLine?.kind === "user" ? "text-graphite" : "text-ink"}`}>
              {state.micPaused ? "Listening paused." : (lastLine?.text ?? "Listening.")}
            </p>
          </div>
          {state.phase === "live" ? (
            <button
              type="button"
              aria-pressed={state.micPaused}
              aria-label={state.micPaused ? "Resume listening" : "Pause listening"}
              onClick={() => controller.setListeningPaused(!state.micPaused)}
              className={`tap shrink-0 rounded-md border px-3 text-sm font-semibold ${
                state.micPaused ? "border-redline bg-redline-wash text-redline" : "border-draft hover:bg-vellum"
              }`}
            >
              {state.micPaused ? "Resume" : "Pause"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void controller.end()}
            className="tap shrink-0 rounded-md border border-graphite px-3 text-sm font-semibold hover:bg-vellum"
          >
            End
          </button>
        </div>
      ) : null}

      <div className="p-4">

      <div className="flex gap-2">
        <button
          type="button"
          data-testid="start-session"
          disabled={!canStart}
          onClick={() => containerRef.current && void controller.start(containerRef.current)}
          className="tap flex-1 rounded-lg bg-ink px-3 py-2.5 text-sm font-semibold text-white shadow-panel hover:bg-ink/90 disabled:cursor-not-allowed disabled:bg-draft disabled:text-pencil disabled:shadow-none"
        >
          {state.phase === "starting" ? "Starting…" : "Start session"}
        </button>
        <button
          type="button"
          data-testid="end-session"
          disabled={state.phase !== "starting" && state.phase !== "live"}
          onClick={() => void controller.end()}
          className="tap flex-1 rounded-lg border border-draft px-3 py-2.5 text-sm font-semibold hover:bg-vellum disabled:cursor-not-allowed disabled:opacity-40"
        >
          End session
        </button>
      </div>

      {state.phase === "live" ? (
        <div className="mt-2 flex gap-2" data-testid="live-controls">
          <button
            type="button"
            aria-pressed={state.micPaused}
            onClick={() => controller.setListeningPaused(!state.micPaused)}
            className={`tap flex-1 rounded-md border px-3 py-2 text-sm font-semibold ${
              state.micPaused ? "border-redline bg-redline-wash text-redline" : "border-draft hover:bg-vellum"
            }`}
            data-testid="pause-listening"
          >
            {state.micPaused ? "Resume listening" : "Pause listening"}
          </button>
          <button
            type="button"
            onClick={() => controller.stopTalking()}
            className="tap flex-1 rounded-md border border-draft px-3 py-2 text-sm hover:bg-vellum"
            data-testid="stop-talking"
          >
            Stop talking
          </button>
        </div>
      ) : null}
      {allowanceLine && !busy ? (
        <p className={`mt-2 text-xs ${allowanceLine.blocked ? "text-redline" : "text-pencil"}`} role="status" data-testid="voice-allowance">
          {allowanceLine.text}
          {allowance?.tier === "guest" ? (
            <>
              {" "}
              <a href="/login" className="underline hover:text-graphite">Sign in</a>
            </>
          ) : null}
          {allowanceLine.upgrade ? (
            <>
              {" "}
              <a href="/pricing" className="font-semibold underline hover:text-graphite" data-testid="see-plans">See plans</a>
            </>
          ) : null}
        </p>
      ) : null}
      {state.micPaused && state.phase === "live" ? (
        <p className="mt-1.5 text-xs text-redline" role="status">
          Avery can&apos;t hear you. Resume listening when you&apos;re ready.
        </p>
      ) : null}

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
          className="tap inline-flex items-center text-xs text-pencil underline hover:text-graphite disabled:opacity-40 lg:inline"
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

      {readiness && !busy && !canStart && !allowanceLine?.blocked ? (
        <p className="mt-2 text-xs text-redline" role="status" data-testid="not-ready">
          Live sessions aren&apos;t available on this server right now. Connection details shows why.
        </p>
      ) : null}

      <details className="mt-3 text-[11px] text-pencil" data-testid="diagnostics">
        <summary className="tap inline-flex cursor-pointer items-center lg:list-item">Connection details</summary>
        <dl className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5" data-testid="readiness">
          <dt>Live sessions</dt>
          <dd>{readiness ? (readiness.liveSessionsEnabled ? "enabled" : "disabled") : "…"}</dd>
          <dt>Server API key</dt>
          <dd>{readiness ? (readiness.apiKeyConfigured ? "configured" : "missing") : "…"}</dd>
          <dt>Omniagent</dt>
          <dd>{readiness ? (readiness.agentConfigured ? "configured" : "not created") : "…"}</dd>
          <dt>Voice minutes used</dt>
          <dd>{allowance ? allowance.usedMinutes : "…"}</dd>
        </dl>
        {state.events.length ? (
          <>
            <p className="mt-2 font-semibold">Session events ({state.events.length})</p>
            <ol className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
              {state.events.map((e, i) => (
                <li key={`${e.at}-${i}`}>
                  <time className="tabular-nums">{e.at.slice(11, 19)}</time> {e.label}
                </li>
              ))}
            </ol>
          </>
        ) : null}
      </details>
      </div>
    </section>
  );
}
