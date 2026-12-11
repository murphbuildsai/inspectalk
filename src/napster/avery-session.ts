import type {
  NapsterCompanionApiConfig,
  NapsterCompanionApiInstance,
} from "@touchcastllc/napster-companion-api";
import { reduceCaptions, type CaptionEntry } from "./captions";

/**
 * Browser-side controller for one Avery WebRTC session via the official
 * Napster Web SDK (v2). Framework-agnostic and dependency-injected so the
 * lifecycle (duplicate-init protection, cleanup, error handling) is unit-tested
 * with a mocked SDK.
 *
 * Billing safety: nothing here runs on page load. A session only starts from an
 * explicit start() call wired to the "Start session" button.
 */

export type SdkStatus = Parameters<NonNullable<NapsterCompanionApiConfig["onSessionStatusChange"]>>[0];
type SdkEventMessage = Parameters<NonNullable<NapsterCompanionApiConfig["onData"]>>[0];

export type SessionPhase = "idle" | "starting" | "live" | "ending" | "error";

export type SessionState = {
  phase: SessionPhase;
  sdkStatus: SdkStatus | null;
  error: string | null;
  events: { at: string; label: string }[];
  captions: CaptionEntry[];
  /** Pause listening (D-053): the mic is muted but the session stays open. */
  micPaused: boolean;
};

export type SdkModule = {
  NapsterCompanionApiSdk: {
    init: (getToken: () => Promise<string>, config?: NapsterCompanionApiConfig) => Promise<NapsterCompanionApiInstance>;
  };
};

export type AveryControllerDeps = {
  loadSdk: () => Promise<SdkModule>;
  fetchImpl?: typeof fetch;
  /** Must register Edge MCP tools before the SDK initializes. */
  beforeInit?: () => void;
  /** Companion photo shown by the SDK while connecting. */
  photoUrl?: string;
  now?: () => string;
};

/** How often the app reports in while Avery is live. The server ends sessions silent for 150 s. */
export const HEARTBEAT_MS = 60_000;

export const CLIENT_HEADER = { "x-sitescribe-client": "sitescribe-web" } as const;

const FRIENDLY_ERRORS: Record<string, string> = {
  LIVE_SESSIONS_DISABLED: "Live sessions are disabled on the server (SITESCRIBE_LIVE_SESSIONS_ENABLED).",
  API_KEY_MISSING: "The server has no Napster API key configured.",
  AGENT_NOT_CONFIGURED: "No Omniagent configured. Run npm run napster:ensure-agent.",
  RATE_LIMITED: "Please wait a few seconds before starting another session.",
  SESSION_CAP_REACHED: "Session cap for this dev server reached (spend guard). Restart the server to reset.",
  TOO_MANY_ACTIVE: "Too many sessions are running right now. Try again in a minute.",
  AUTH_REQUIRED: "You're signed out. Sign in again to talk to Avery.",
  DAILY_LIMIT: "You've reached today's session allowance (spend guard).",
  IDENTITY_NOT_CONFIGURED: "The server's memory-identity secret isn't configured. See README setup.",
  GLOBAL_DAILY_LIMIT: "Today's demo sessions are used up. Please try again tomorrow.",
  GUEST_VOICE_USED: "You've used the demo's voice session. Sign in with Google for a free voice trial.",
  VOICE_MINUTES_USED: "You've used your voice minutes for this period. You can keep inspecting by hand, or upgrade on the Pricing page.",
  PLAN_REQUIRED: "Your trial has ended. Choose a plan on the Pricing page to keep using Avery.",
  ALREADY_LIVE: "Avery is still connected on another device or tab. End it there, or try again in a couple of minutes.",
  HOST_NOT_ALLOWED: "This address isn't allowed to start sessions.",
  SIGN_IN_NOT_CONFIGURED: "Sign-in isn't configured on this deployment.",
  USAGE_CHECK_FAILED: "Couldn't check your session allowance. Is the database migration applied?",
  ConcurrentSessionLimitReached: "Napster concurrent session limit reached.",
  InactiveSubscription: "Napster account has no remaining credits.",
  RequestRateLimitExceeded: "Napster rate limit hit. Try again in a moment.",
};

export class AveryController {
  private state: SessionState = { phase: "idle", sdkStatus: null, error: null, events: [], captions: [], micPaused: false };
  private readonly listeners = new Set<() => void>();
  private instance: NapsterCompanionApiInstance | null = null;
  private sessionRef: string | null = null;
  private cancelRequested = false;
  private micPoll: ReturnType<typeof setInterval> | null = null;
  private autoEnd: ReturnType<typeof setTimeout> | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private maxMinutes: number | null = null;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => string;

  constructor(private readonly deps: AveryControllerDeps) {
    this.fetchImpl = deps.fetchImpl ?? ((...args) => fetch(...args));
    this.now = deps.now ?? (() => new Date().toISOString());
  }

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Start a session. Ignored (returns false) unless idle or in error — prevents duplicate init. */
  async start(container: HTMLElement): Promise<boolean> {
    if (this.state.phase !== "idle" && this.state.phase !== "error") return false;
    this.cancelRequested = false;
    this.set({ phase: "starting", sdkStatus: null, error: null, captions: [], micPaused: false });
    this.event("Start requested");

    try {
      this.deps.beforeInit?.();
      const { NapsterCompanionApiSdk } = await this.deps.loadSdk();
      const instance = await NapsterCompanionApiSdk.init(this.getToken, {
        layout: { type: "inline", mountContainer: container },
        // `avery-stage` lets our CSS apply the close-up crop to the SDK's video (D-042).
        style: { view: "rectangle", accentColor: "#244a6e", className: "avery-stage" },
        agent: this.deps.photoUrl ? { photoUrl: this.deps.photoUrl } : {},
        // The SDK's own controls (incl. its mic button) stay on: they worked in every live test. Our Pause
        // listening button mirrors the SDK's mic state (polled while live), so the two never disagree (D-053, D-054).
        onSessionStatusChange: (status) => {
          this.set({ sdkStatus: status });
          this.event(`SDK status: ${status}`);
        },
        onAvatarReady: (isReady) => {
          if (isReady && this.state.phase === "starting") {
            this.set({ phase: "live" });
            this.event("Avery is live");
            // Mirror the SDK's real mic state: if it starts muted, the panel must offer "Resume listening".
            queueMicrotask(() => this.syncMicState(true));
            this.startLiveTimers();
          }
        },
        onError: (error) => this.handleSdkError(error),
        onDestroy: () => this.handleDestroyed(),
        onData: (message) => this.handleData(message),
      });

      if (this.cancelRequested) {
        instance.destroy();
        return false;
      }
      this.instance = instance;
      return true;
    } catch (error) {
      this.instance = null;
      this.set({ phase: "error", error: describeError(error) });
      this.event(`Start failed: ${describeError(error)}`);
      return false;
    }
  }

  /** End the session and release mic, WebRTC connection and DOM. Safe to call repeatedly. */
  async end(): Promise<void> {
    if (this.state.phase === "idle" || this.state.phase === "ending") return;
    this.cancelRequested = true;
    const instance = this.instance;
    this.set({ phase: "ending" });
    this.event("End requested");
    if (instance) {
      instance.destroy(); // fires onDestroy → handleDestroyed
    } else {
      await this.releaseServerSession();
      this.set({ phase: "idle", sdkStatus: null });
    }
  }

  /** Mute or unmute the inspector's microphone without ending the session. Returns false if not live. */
  setListeningPaused(paused: boolean): boolean {
    const instance = this.instance;
    if (!instance || this.state.phase !== "live") return false;
    try {
      if (paused) instance.muteMic();
      else instance.unmuteMic();
    } catch (error) {
      this.event(`Mic toggle failed: ${describeError(error)}`);
      return false;
    }
    const muted = readMicMuted(instance, paused);
    this.set({ micPaused: muted });
    this.event(muted ? "Listening paused (microphone muted)" : "Listening resumed");
    return muted === paused;
  }

  /** Read the SDK's mic flag into our state; log it on the first read and whenever it changes. */
  private syncMicState(log = false) {
    const instance = this.instance as { isMicMuted?: boolean } | null;
    if (!instance || typeof instance.isMicMuted !== "boolean") {
      if (log) this.event("Microphone state: unknown");
      return;
    }
    const muted = instance.isMicMuted;
    if (!log && muted === this.state.micPaused) return;
    this.set({ micPaused: muted });
    this.event(muted ? "Microphone is muted. Press Resume listening." : "Microphone is on");
  }

  /** While live: mirror the SDK mic (its own button can change it) and end the session at the server's time limit. */
  private startLiveTimers() {
    this.stopLiveTimers();
    this.micPoll = setInterval(() => this.syncMicState(), 1000);
    // "Still here" signal (D-073): if it stops (phone died), the server ends the session within ~2 minutes.
    void this.sendHeartbeat();
    this.heartbeat = setInterval(() => void this.sendHeartbeat(), HEARTBEAT_MS);
    if (this.maxMinutes) {
      this.autoEnd = setTimeout(() => {
        this.event(`Time limit reached (${this.maxMinutes} min). Ending the session.`);
        void this.end();
      }, this.maxMinutes * 60_000);
    }
  }

  private stopLiveTimers() {
    if (this.micPoll) clearInterval(this.micPoll);
    if (this.autoEnd) clearTimeout(this.autoEnd);
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.micPoll = null;
    this.autoEnd = null;
    this.heartbeat = null;
  }

  private async sendHeartbeat() {
    const ref = this.sessionRef;
    if (!ref || this.state.phase !== "live") return;
    try {
      const res = await this.fetchImpl("/api/napster/session", {
        method: "PATCH",
        headers: { ...CLIENT_HEADER, "Content-Type": "application/json" },
        body: JSON.stringify({ sessionRef: ref }),
      });
      if (!res.ok) return; // a missed beat is fine; the server allows ~2 minutes
      const body = (await res.json().catch(() => null)) as { live?: unknown } | null;
      if (body?.live === false && this.sessionRef === ref) {
        this.event("The session was closed on the server. Ending it here.");
        void this.end();
      }
    } catch {
      // Offline for a moment: the next beat retries.
    }
  }

  /** Interrupt Avery's current reply. */
  stopTalking(): void {
    if (!this.instance || this.state.phase !== "live") return;
    try {
      this.instance.stopAvatarTalking();
      this.event("Avery interrupted");
    } catch (error) {
      this.event(`Interrupt failed: ${describeError(error)}`);
    }
  }

  private getToken = async (): Promise<string> => {
    const response = await this.fetchImpl("/api/napster/session", {
      method: "POST",
      headers: { ...CLIENT_HEADER },
      cache: "no-store",
    });
    let body: { token?: unknown; sessionRef?: unknown; error?: unknown } = {};
    try {
      body = (await response.json()) as typeof body;
    } catch {
      // fall through
    }
    if (!response.ok || typeof body.token !== "string" || !body.token) {
      const code = typeof body.error === "string" ? body.error : `HTTP_${response.status}`;
      throw new SessionTokenError(code);
    }
    this.sessionRef = typeof body.sessionRef === "string" ? body.sessionRef : null;
    const max = (body as { maxMinutes?: unknown }).maxMinutes;
    this.maxMinutes = typeof max === "number" && max > 0 ? max : null;
    this.event("Session token issued by server");
    return body.token;
  };

  private handleSdkError(error: Error) {
    const message = describeError(error);
    this.event(`SDK error: ${message}`);
    // Errors don't always end the session; onDestroy tells us when it has.
    // For a failed getToken the SDK fires onDestroy BEFORE onError, so an error
    // arriving while idle means the attempt already ended: surface it.
    if (this.state.phase === "idle") this.set({ phase: "error", error: message });
    else if (this.state.phase !== "ending") this.set({ error: message });
  }

  private handleDestroyed() {
    this.stopLiveTimers();
    this.instance = null;
    const hadError = Boolean(this.state.error) && this.state.phase !== "ending";
    this.event("Session torn down (mic and WebRTC released)");
    void this.releaseServerSession();
    this.set({ phase: hadError ? "error" : "idle", sdkStatus: null, micPaused: false });
  }

  private handleData(message: SdkEventMessage) {
    if (message.event === "avatar_state_changed" && message.data?.state) {
      this.event(`Avatar state: ${message.data.state}`);
    }
    const captions = reduceCaptions(this.state.captions, message);
    if (captions !== this.state.captions) this.set({ captions });
  }

  private async releaseServerSession() {
    const ref = this.sessionRef;
    this.sessionRef = null;
    if (!ref) return;
    try {
      await this.fetchImpl("/api/napster/session", {
        method: "DELETE",
        headers: { ...CLIENT_HEADER, "Content-Type": "application/json" },
        body: JSON.stringify({ sessionRef: ref }),
        keepalive: true,
      });
    } catch {
      // Best effort: the server's max-duration timer is the backstop.
    }
  }

  private set(patch: Partial<SessionState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  private event(label: string) {
    this.set({ events: [{ at: this.now(), label }, ...this.state.events].slice(0, 40) });
  }
}

export class SessionTokenError extends Error {
  constructor(readonly code: string) {
    super(FRIENDLY_ERRORS[code] ?? `Could not obtain a session token (${code}).`);
    this.name = "SessionTokenError";
  }
}

function describeError(error: unknown): string {
  if (error instanceof SessionTokenError) return error.message;
  if (error instanceof Error) {
    const ctx = (
      error as {
        context?: { reason?: string; event?: string; name?: string; error?: { name?: string; message?: string } };
      }
    ).context;
    const reason = ctx?.reason ?? ctx?.event;
    if (error.name === "ConnectionError" && reason === "no_credits_left") return FRIENDLY_ERRORS.InactiveSubscription!;
    // SDK wraps getUserMedia failures as "Failed to access user media" with context { error, name }.
    const mediaErrorName = ctx?.name ?? ctx?.error?.name;
    if (mediaErrorName || /user media/i.test(error.message)) {
      const detail = ctx?.error?.message ? ` — ${ctx.error.message}` : "";
      return `Microphone unavailable (${mediaErrorName ?? "unknown"}${detail}). Use "Test microphone" for the cause.`;
    }
    return reason ? `${error.name}: ${reason}` : `${error.name}: ${error.message}`;
  }
  return "Unknown error";
}

/** The SDK's own flag is the truth when available; otherwise trust the call we just made. */
function readMicMuted(instance: { isMicMuted?: boolean }, fallback: boolean): boolean {
  return typeof instance.isMicMuted === "boolean" ? instance.isMicMuted : fallback;
}
