"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { describeAuthError } from "@/lib/auth-errors";
import { CLIENT_HEADER } from "@/napster/avery-session";

const EmailSchema = z.string().trim().email().max(254);

export function LoginForm({ demoEnabled, linkError }: { demoEnabled: boolean; linkError: string | null }) {
  const [email, setEmail] = useState("");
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
    setStatus({ kind: "busy" });
    const res = await fetch("/api/auth/demo", { method: "POST", headers: { ...CLIENT_HEADER } });
    if (res.ok) window.location.assign("/");
    else setStatus({ kind: "error", message: "Demo sign-in is unavailable right now." });
  }

  const emailForm = (
    <form onSubmit={sendLink} className="space-y-2">
      <label htmlFor="email" className="block text-sm font-medium">
        {demoEnabled ? "Or sign in with your email" : "Sign in with your email"}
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
            {status.kind === "busy" ? "Opening the demo…" : "Try the demo"}
          </button>
          <p className="mt-2 text-xs text-pencil">No email needed. Opens your own private demo inspection.</p>
        </div>
      ) : null}

      {emailForm}

      {status.message ? (
        <p role="status" className={`text-sm ${status.kind === "error" ? "text-redline" : "text-stamp"}`}>
          {status.message}
        </p>
      ) : null}
    </div>
  );
}
