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

  return (
    <div className="space-y-4 rounded-lg border border-draft bg-sheet p-5">
      <form onSubmit={sendLink} className="space-y-2">
        <label htmlFor="email" className="block text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="inspector@yourcompany.com"
          className="w-full rounded-md border border-draft px-3 py-2 text-sm"
          data-testid="login-email"
        />
        <button
          type="submit"
          disabled={status.kind === "busy"}
          className="w-full rounded-md bg-graphite px-3 py-2 text-sm font-medium text-white hover:bg-graphite/90 disabled:opacity-50"
        >
          Email me a sign-in link
        </button>
      </form>

      {demoEnabled ? (
        <>
          <div className="flex items-center gap-2 text-xs text-pencil">
            <span className="h-px flex-1 bg-draft-soft" /> or <span className="h-px flex-1 bg-draft-soft" />
          </div>
          <button
            type="button"
            onClick={() => void useDemo()}
            disabled={status.kind === "busy"}
            data-testid="demo-sign-in"
            className="w-full rounded-md bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-50"
          >
            Try the demo account
          </button>
        </>
      ) : null}

      {status.message ? (
        <p role="status" className={`text-sm ${status.kind === "error" ? "text-redline" : "text-stamp"}`}>
          {status.message}
        </p>
      ) : null}
    </div>
  );
}
