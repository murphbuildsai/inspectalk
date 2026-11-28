"use client";

import { useState } from "react";
import { CLIENT_HEADER } from "@/napster/avery-session";

/**
 * "Try the demo" on the landing page: the same server route as the sign-in page (D-064), so each visitor gets a
 * private guest workspace. Without the demo (or in local mode) it links to the app instead.
 */
export function DemoButton({ demoEnabled, className = "", label = "Try the demo" }: { demoEnabled: boolean; className?: string; label?: string }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const base = `inline-flex h-12 items-center justify-center rounded-lg bg-mint px-6 text-[15px] font-semibold text-forest transition-colors hover:bg-[#8fe6d0] focus-visible:outline-mint disabled:opacity-60 ${className}`;

  if (!demoEnabled) {
    return (
      <a href="/login" className={base}>
        Open Inspectalk
      </a>
    );
  }

  async function start() {
    setState("busy");
    try {
      const res = await fetch("/api/auth/demo", { method: "POST", headers: { ...CLIENT_HEADER } });
      if (res.ok) return window.location.assign("/");
    } catch {
      /* fall through to the error message */
    }
    setState("error");
  }

  return (
    <span className="inline-flex flex-col items-start gap-2">
      <button type="button" onClick={() => void start()} disabled={state === "busy"} className={base} data-testid="landing-demo">
        {state === "busy" ? "Opening your demo…" : label}
      </button>
      {state === "error" ? (
        <span role="alert" className="text-sm text-[#f3a89f]">
          The demo couldn&apos;t open just now. Try again, or sign in with your email.
        </span>
      ) : null}
    </span>
  );
}
