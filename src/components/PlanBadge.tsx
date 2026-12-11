"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CLIENT_HEADER } from "@/napster/avery-session";
import { daysLeft, type Tier, type VoiceAllowance } from "./voice-allowance";

const PLAN_NAMES: Partial<Record<Tier, string>> = { solo: "Solo plan", pro: "Pro plan", inspector: "Inspector plan" };

const CTA =
  "tap inline-flex min-h-9 items-center whitespace-nowrap rounded-md bg-mint px-3 text-xs font-semibold text-forest hover:bg-[#8fe6d0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint";

/**
 * Plan status in the top bar (D-074), so the way to buy is always one tap away instead of inside the account menu.
 * Trial: days left + See plans. Trial over: Choose a plan. Paid: a quiet plan label. Guests and the demo: Start free trial.
 */
export function PlanBadge({ isGuest, isDemo }: { isGuest: boolean; isDemo: boolean }) {
  const [tier, setTier] = useState<Tier | null>(null);
  const [trialEndsAt, setTrialEndsAt] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  async function startTrial() {
    setLeaving(true);
    try {
      await fetch("/api/auth/signout", { method: "POST", headers: { ...CLIENT_HEADER } });
    } catch {
      // Even if sign-out fails, the login page offers the way in.
    }
    window.location.assign("/login");
  }

  useEffect(() => {
    if (isGuest || isDemo) return;
    let active = true;
    fetch("/api/napster/allowance", { cache: "no-store", headers: { ...CLIENT_HEADER } })
      .then((r) => (r.ok ? (r.json() as Promise<{ allowance: VoiceAllowance | null }>) : null))
      .then((body) => {
        if (!active || !body?.allowance) return;
        setTier(body.allowance.tier);
        setTrialEndsAt(body.allowance.trialEndsAt);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isGuest, isDemo]);

  if (isGuest || isDemo) {
    // A demo visitor is signed in (anonymously or as the shared demo), and /login sends signed-in people back to the
    // app, so leave the demo first. Signing up with Google then starts the 14-day trial automatically.
    return (
      <button
        type="button"
        disabled={leaving}
        onClick={() => void startTrial()}
        className={`${CTA} disabled:opacity-60`}
        data-testid="plan-badge"
      >
        {leaving ? "Opening sign-up…" : "Start free trial"}
      </button>
    );
  }
  if (tier === "trial") {
    const days = daysLeft(trialEndsAt);
    return (
      <div className="flex items-center gap-2" data-testid="plan-badge">
        <span className="hidden whitespace-nowrap text-xs text-pencil sm:inline">
          Free trial · {days} {days === 1 ? "day" : "days"} left
        </span>
        <Link href="/pricing" className={CTA}>
          See plans
        </Link>
      </div>
    );
  }
  if (tier === "expired") {
    return (
      <div className="flex items-center gap-2" data-testid="plan-badge">
        <span className="hidden whitespace-nowrap text-xs text-redline sm:inline">Trial ended</span>
        <Link href="/pricing" className={CTA}>
          Choose a plan
        </Link>
      </div>
    );
  }
  const plan = tier ? PLAN_NAMES[tier] : undefined;
  if (plan) {
    return (
      <span className="hidden whitespace-nowrap rounded-md border border-draft-soft px-2 py-1 text-xs text-pencil sm:inline" data-testid="plan-badge">
        {plan}
      </span>
    );
  }
  return null;
}
