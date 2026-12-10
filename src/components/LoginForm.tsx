"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { describeAuthError } from "@/lib/auth-errors";
import { CLIENT_HEADER } from "@/napster/avery-session";

const EmailSchema = z.string().trim().email().max(254);

export function LoginForm({ demoEnabled, linkError }: { demoEnabled: boolean; linkError: string | null }) {
  const [email, setEmail] = useState("");
  const [busyAction, setBusyAction] = useState<"google" | "demo" | null>(null);
  const [status, setStatus] = useState<{ kind: "idle" | "sent" | "error" | "busy"; message?: string }>(
    linkError ? { kind: "error", message: describeAuthError(linkError) } : { kind: "idle" },
  );

  // Supabase may also report link errors in the URL fragment, which never reaches the server.
  useEffect(() => {
    const hashCode = new URLSearchParams(window.location.hash.slice(1)).get("error_code");
    if (hashCode && !linkError) setStatus({ kind: "error", message: describeAuthError(hashCode) });
  }, [linkError]);

  async function sendLink(event: React.FormEvent) {
    event.preventDefault();
    const parsed = EmailSchema.safeParse(email);
    if (!parsed.success) return setStatus({ kind: "error", message: "Enter a valid email address." });
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return setStatus({ kind: "error", message: "Sign-in isn't configured." });
    setBusyAction(null);
    setStatus({ kind: "busy" });
    const { error } = await supabase.auth.signInWithOtp({
      email: parsed.data,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setStatus(
      error
        ? { kind: "error", message: describeAuthError(error.code ?? (error.status === 429 ? "over_email_send_rate_limit" : null)) }
        : {
            kind: "sent",
            message: `Check ${parsed.data} for your sign-in link. Open only the newest email; each link works once.`,
          },
    );
  }

  async function useDemo() {
    setBusyAction("demo");
    setStatus({ kind: "busy" });
    const res = await fetch("/api/auth/demo", { method: "POST", headers: { ...CLIENT_HEADER } });
    if (res.ok) window.location.assign("/");
    else setStatus({ kind: "error", message: "Demo sign-in is unavailable right now." });
  }

  async function useGoogle() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return setStatus({ kind: "error", message: describeAuthError("not_configured") });
    setBusyAction("google");
    setStatus({ kind: "busy" });
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) setStatus({ kind: "error", message: describeAuthError(error.code ?? "oauth_failed") });
    } catch {
      setStatus({ kind: "error", message: describeAuthError("oauth_failed") });
    }
  }

  const emailForm = (
    <form onSubmit={sendLink} className="space-y-2">
      <label htmlFor="email" className="block text-sm font-medium">
        Or get a one-time email link
      </label>
      <div className="flex gap-2">
        <input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="inspector@yourcompany.com"
          className="tap min-w-0 flex-1 rounded-md border border-draft bg-sheet px-3 py-2 text-sm"
          data-testid="login-email"
        />
        <button
          type="submit"
          disabled={status.kind === "busy"}
          className="tap shrink-0 rounded-md border border-graphite bg-sheet px-3 py-2 text-sm font-medium hover:bg-vellum disabled:opacity-50"
        >
          Send link
        </button>
      </div>
      <p className="text-xs text-pencil">We&apos;ll email you a one-time sign-in link.</p>
    </form>
  );

  return (
    <div className="space-y-6">
      {demoEnabled ? (
        <div>
          <button
            type="button"
            onClick={() => void useDemo()}
            disabled={status.kind === "busy"}
            data-testid="demo-sign-in"
            className="tap w-full rounded-md bg-ink px-5 py-3 text-base font-semibold text-white shadow-[0_2px_0_rgb(31_36_40/0.25)] hover:bg-ink/90 disabled:opacity-50"
          >
            {status.kind === "busy" && busyAction === "demo" ? "Opening the demo…" : "Try the demo"}
          </button>
          <p className="mt-2 text-xs text-pencil">No email needed. Opens your own private demo inspection.</p>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => void useGoogle()}
        disabled={status.kind === "busy"}
        className="tap flex w-full items-center justify-center gap-3 rounded-md border border-graphite bg-sheet px-5 py-3 text-base font-semibold text-ink hover:bg-vellum disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z" />
          <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.59A10 10 0 0 0 12 22Z" />
          <path fill="#FBBC05" d="M6.41 13.92a6 6 0 0 1 0-3.84V7.49H3.07a10 10 0 0 0 0 9.02l3.34-2.59Z" />
          <path fill="#EA4335" d="M12 5.96c1.47 0 2.79.51 3.82 1.51l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.93 5.49l3.34 2.59C7.2 7.72 9.4 5.96 12 5.96Z" />
        </svg>
        {status.kind === "busy" && busyAction === "google" ? "Continuing to Google…" : "Continue with Google"}
      </button>

      {emailForm}

      {status.message ? (
        <p role="status" className={`text-sm ${status.kind === "error" ? "text-redline" : "text-stamp"}`}>
          {status.message}
        </p>
      ) : null}
    </div>
  );
}
