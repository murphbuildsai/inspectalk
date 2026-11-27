/**
 * Free, local microphone diagnostic (no Napster session, no credits).
 * The Web SDK reports `permissionBlocked` for ANY getUserMedia failure, so this
 * check surfaces the real browser error to tell the causes apart.
 */

export type MicCheckResult = {
  ok: boolean;
  secureContext: boolean;
  permissionState: PermissionState | "unknown";
  audioInputCount: number | null;
  errorName: string | null;
  errorMessage: string | null;
  advice: string;
};

/** Same constraints the Napster Web SDK 2.0.0 requests. */
export const SDK_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

type Env = {
  mediaDevices?: Pick<MediaDevices, "getUserMedia" | "enumerateDevices">;
  permissions?: Pick<Permissions, "query">;
  isSecureContext: boolean;
};

export async function runMicCheck(env: Env): Promise<MicCheckResult> {
  const base = {
    secureContext: env.isSecureContext,
    permissionState: "unknown" as MicCheckResult["permissionState"],
    audioInputCount: null as number | null,
  };

  try {
    const status = await env.permissions?.query({ name: "microphone" as PermissionName });
    if (status) base.permissionState = status.state;
  } catch {
    // Some browsers don't support querying "microphone".
  }

  if (!env.mediaDevices?.getUserMedia) {
    return { ok: false, ...base, errorName: "Unsupported", errorMessage: null, advice: adviceFor("Unsupported", base) };
  }

  try {
    const stream = await env.mediaDevices.getUserMedia({ audio: SDK_AUDIO_CONSTRAINTS, video: false });
    stream.getTracks().forEach((t) => t.stop());
    base.audioInputCount = await countInputs(env);
    return { ok: true, ...base, errorName: null, errorMessage: null, advice: "Microphone works. You can start a session." };
  } catch (error) {
    base.audioInputCount = await countInputs(env);
    const name = error instanceof Error || (error && typeof error === "object" && "name" in error)
      ? String((error as { name: unknown }).name)
      : "UnknownError";
    const message = error instanceof Error ? error.message : null;
    return { ok: false, ...base, errorName: name, errorMessage: message, advice: adviceFor(name, base, message) };
  }
}

async function countInputs(env: Env): Promise<number | null> {
  try {
    const devices = await env.mediaDevices!.enumerateDevices();
    return devices.filter((d) => d.kind === "audioinput").length;
  } catch {
    return null;
  }
}

export function adviceFor(
  name: string,
  ctx: { secureContext: boolean; permissionState: string; audioInputCount: number | null },
  message?: string | null,
): string {
  if (!ctx.secureContext) return "This page is not a secure context. Open it at http://localhost:3000 (not the network IP).";
  switch (name) {
    case "NotAllowedError":
      if (ctx.permissionState === "granted" || /system/i.test(message ?? "")) {
        return "The site is allowed, but the operating system blocked the browser. In Windows Settings → Privacy & security → Microphone, turn on 'Microphone access' and 'Let desktop apps access your microphone', then reload.";
      }
      return "The browser denied microphone access for this site. Click the lock/tune icon in the address bar → Site settings → Microphone → Allow, then reload.";
    case "NotFoundError":
    case "OverconstrainedError":
      return ctx.audioInputCount === 0
        ? "No microphone was found. Connect or enable a microphone (Windows Sound settings → Input), then reload."
        : "The selected microphone isn't available. Pick a working input in the browser's site settings or Windows Sound settings.";
    case "NotReadableError":
    case "AbortError":
      return "The microphone exists but couldn't be opened. It's usually in use by another app (Teams, Zoom, Discord, OBS) or the driver is busy. Close those apps, then try again.";
    case "SecurityError":
      return "Microphone blocked by a security policy (for example an embedded or in-app browser). Open http://localhost:3000 directly in Chrome or Edge.";
    case "Unsupported":
      return "This browser doesn't expose getUserMedia. Use Chrome or Edge 105+.";
    default:
      return "Unexpected microphone error. Try Chrome or Edge at http://localhost:3000 and check Windows microphone privacy settings.";
  }
}
