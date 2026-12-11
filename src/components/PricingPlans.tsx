"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CLIENT_HEADER } from "@/napster/avery-session";
import type { Tier, VoiceAllowance } from "./voice-allowance";

type Plan = "solo" | "pro" | "inspector";

const PLAN_NAMES: Record<Plan, string> = { solo: "Solo", pro: "Pro", inspector: "Inspector" };

/** Checkout and account-menu billing both use the same authenticated portal flow. */
export async function openBilling(plan?: Plan): Promise<void> {
  const res = await fetch(plan ? "/api/billing/checkout" : "/api/billing/portal", {
    method: "POST",
    headers: { ...CLIENT_HEADER, ...(plan ? { "Content-Type": "application/json" } : {}) },
    ...(plan ? { body: JSON.stringify({ plan }) } : {}),
  });
  const body = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (body?.error === "BILLING_NOT_CONFIGURED") {
    throw new Error("Payments aren't switched on yet. Check back soon.");
  }
  // Another tab or a webhook may have updated the plan since the allowance was loaded.
  if (plan && res.status === 409 && body?.error === "ALREADY_SUBSCRIBED") return openBilling();
  if (res.status === 401 || body?.error === "MEMBER_ACCOUNT_REQUIRED") {
    window.location.assign("/login");
    return;
  }
  if (!res.ok || typeof body?.url !== "string" || !body.url) {
    throw new Error("Couldn't open billing. Please try again.");
  }
  window.location.assign(body.url);
}

/** Static card contents come from the server page; only the account-aware actions need JavaScript. */
export function PricingPlans({ solo, pro, inspector }: Record<Plan, ReactNode>) {
  const [tier, setTier] = useState<Tier | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [cancelled, setCancelled] = useState(false);
  const [busy, setBusy] = useState<Plan | null>(null);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCancelled(new URLSearchParams(window.location.search).get("billing") === "cancelled");
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    async function load() {
      try {
        const res = await fetch("/api/napster/allowance", { headers: { ...CLIENT_HEADER }, cache: "no-store" });
        if (res.status === 401) {
          if (active) setTier(null);
          return;
        }
        if (!res.ok) throw new Error("Allowance unavailable");
        const body = (await res.json()) as { allowance: VoiceAllowance | null };
        if (active) setTier(body.allowance?.tier ?? null);
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [attempt]);

  async function choose(plan: Plan) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(plan);
    setError(null);
    try {
      await openBilling(subscribed ? undefined : plan);
    } catch (err) {
      setError(err instanceof Error && err.message === "Payments aren't switched on yet. Check back soon."
        ? err.message : "Couldn't open billing. Please try again.");
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  const subscribed = tier === "solo" || tier === "pro" || tier === "inspector";
  const details = { solo, pro, inspector };
  const startTrial = tier === null || tier === "guest" || tier === "demo";
  const buttonClass = "mt-8 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-mint px-5 py-3 text-sm font-semibold text-forest hover:bg-[#8fe6d0] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mint disabled:opacity-50";

  return (
    <div>
      {cancelled ? <p role="status" className="mb-6 rounded-lg border border-white/15 p-4 text-[#cfdcd7]">Checkout cancelled — nothing was charged.</p> : null}
      <div className="grid gap-6 md:grid-cols-3">
        {(["solo", "pro", "inspector"] as const).map((plan) => (
          <article key={plan} aria-label={`${PLAN_NAMES[plan]} plan`} className={`flex flex-col rounded-2xl border p-6 sm:p-8 ${plan === "pro" ? "border-mint/60 bg-[#0d2521]" : "border-white/15 bg-[#0b1c1a]"}`}>
            <div className="flex-1">{details[plan]}</div>
            {loading || loadError ? (
              <button type="button" disabled className={buttonClass}>{loading ? "Loading plan…" : "Plan unavailable"}</button>
            ) : tier === plan ? (
              <p className="mt-8 flex min-h-12 items-center justify-center rounded-lg border border-mint/40 font-semibold text-mint">Your plan</p>
            ) : startTrial ? (
              <Link href="/login" className={buttonClass}>Start free trial</Link>
            ) : (
              <button type="button" disabled={busy !== null} onClick={() => void choose(plan)} className={buttonClass}>
                {busy === plan ? "Opening billing…" : subscribed ? "Manage billing" : `Choose ${PLAN_NAMES[plan]}`}
              </button>
            )}
          </article>
        ))}
      </div>
      {loadError ? <p role="alert" className="mt-5 text-sm text-[#cfdcd7]">Couldn&apos;t load your plan. <button type="button" onClick={() => setAttempt((v) => v + 1)} className="min-h-11 px-2 text-mint underline">Try again</button></p> : null}
      {error ? <p role="alert" className="mt-5 text-sm text-[#cfdcd7]">{error}</p> : null}
    </div>
  );
}
