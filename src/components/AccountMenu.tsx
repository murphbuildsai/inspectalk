"use client";

import { useEffect, useId, useRef, useState } from "react";
import { z } from "zod";
import Link from "next/link";
import { InspectionSchema } from "@/domain/schemas";
import { TemplateNameSchema } from "@/domain/templates";
import { saveTemplate } from "@/services/template-client";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { CLIENT_HEADER } from "@/napster/avery-session";
import type { LiveSyncStatus } from "./use-live-sync";
import { InspectionsDialog, OPEN_NEW_INSPECTION_EVENT } from "./InspectionsDialog";
import { daysLeft, type VoiceAllowance } from "./voice-allowance";
import { openBilling } from "./PricingPlans";
import { SUPPORT_EMAIL } from "@/lib/site-pages";

const NameSchema = z.string().trim().min(1).max(60);

const SYNC: Record<LiveSyncStatus, { label: string; dot: string }> = {
  off: { label: "Sync off", dot: "bg-draft" },
  connecting: { label: "Connecting sync…", dot: "bg-draft animate-pulse" },
  live: { label: "Live sync on", dot: "bg-stamp" },
  error: { label: "Sync error", dot: "bg-redline" },
};

/**
 * Account controls folded into the title block (D-050): who is signed in and live-sync state stay
 * visible; the name, reset and sign-out controls open in a small menu.
 */
export function AccountMenu({
  email,
  initialName,
  userId,
  isDemo,
  isGuest = false,
  sync,
}: {
  email: string | null;
  initialName: string | null;
  userId: string | null;
  isDemo: boolean;
  isGuest?: boolean;
  sync: LiveSyncStatus;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initialName ?? "");
  const [savedName, setSavedName] = useState(initialName);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateMessage, setTemplateMessage] = useState<string | null>(null);
  // D-072: members start inspections from a template and can reopen earlier ones.
  const [dialog, setDialog] = useState<"new" | "list" | null>(null);
  const member = Boolean(userId) && !isDemo && !isGuest;
  const [allowance, setAllowance] = useState<VoiceAllowance | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planAttempt, setPlanAttempt] = useState(0);
  const [billingBusy, setBillingBusy] = useState(false);
  const billingBusyRef = useRef(false);
  useEffect(() => {
    if (!open || !member) return;
    let active = true;
    setAllowance(null);
    setPlanLoading(true);
    setPlanError(null);
    async function loadPlan() {
      try {
        const res = await fetch("/api/napster/allowance", { cache: "no-store", headers: { ...CLIENT_HEADER } });
        if (!res.ok) throw new Error("Plan unavailable");
        const body = (await res.json()) as { allowance: VoiceAllowance | null };
        if (!body.allowance) throw new Error("Plan unavailable");
        if (active) setAllowance(body.allowance);
      } catch {
        if (active) setPlanError("Couldn't load your plan.");
      } finally {
        if (active) setPlanLoading(false);
      }
    }
    void loadPlan();
    return () => { active = false; };
  }, [open, member, userId, planAttempt]);

  async function manageBilling() {
    if (billingBusyRef.current) return;
    billingBusyRef.current = true;
    setBillingBusy(true);
    setPlanError(null);
    try {
      await openBilling();
    } catch (error) {
      setPlanError(error instanceof Error && error.message === "Payments aren't switched on yet. Check back soon."
        ? error.message : "Couldn't open billing. Please try again.");
    } finally {
      billingBusyRef.current = false;
      setBillingBusy(false);
    }
  }
  useEffect(() => {
    if (!member) return;
    const openNew = () => setDialog("new");
    window.addEventListener(OPEN_NEW_INSPECTION_EVENT, openNew);
    return () => window.removeEventListener(OPEN_NEW_INSPECTION_EVENT, openNew);
  }, [member]);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const deleteInputId = useId();

  useEffect(() => {
    if (!open) {
      setConfirmDelete(false);
      setDeleteText("");
    }
  }, [open]);

  // Close on Escape or a click outside.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    const parsed = NameSchema.safeParse(name);
    const supabase = getSupabaseBrowserClient();
    if (!parsed.success || !supabase || !userId) return setMessage("Enter a name up to 60 characters.");
    const { error } = await supabase.from("profiles").update({ display_name: parsed.data }).eq("id", userId);
    if (error) return setMessage("Couldn't save your name.");
    setSavedName(parsed.data);
    setMessage("Saved. Avery will use it from your next session.");
  }

  async function saveCurrentTemplate(event: React.FormEvent) {
    event.preventDefault();
    if (!member || savingTemplate) return;
    const parsed = TemplateNameSchema.safeParse(templateName);
    if (!parsed.success) return setTemplateMessage("Enter a template name between 1 and 60 characters.");
    setSavingTemplate(true);
    setTemplateMessage(null);
    try {
      const template = await saveTemplate({ name: parsed.data, fromCurrentInspection: true });
      setShowTemplateForm(false);
      setTemplateName("");
      setTemplateMessage(`Saved ${template.name}. Find it in Templates.`);
    } catch (error) {
      setTemplateMessage(error instanceof Error ? error.message : "Couldn't save the template.");
    } finally {
      setSavingTemplate(false);
    }
  }

  async function newInspection() {
    const res = await fetch("/api/inspections", { method: "POST", headers: { ...CLIENT_HEADER } });
    const body = (await res.json().catch(() => null)) as { inspection?: unknown } | null;
    const parsed = InspectionSchema.safeParse(body?.inspection);
    if (!res.ok || !parsed.success) return setMessage("Couldn't start a new inspection.");
    // Full reload: the server renders the new current inspection and live sync re-subscribes.
    window.location.reload();
  }

  async function signOut() {
    await fetch("/api/auth/signout", { method: "POST", headers: { ...CLIENT_HEADER } });
    window.location.assign("/login");
  }

  async function deleteAccount(event: React.FormEvent) {
    event.preventDefault();
    if (deleteText !== "DELETE" || deleting || !userId || isDemo || isGuest) return;
    setDeleting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/account/delete", { method: "POST", headers: { ...CLIENT_HEADER } });
      const body = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      if (!res.ok || !body?.ok) throw new Error("Account deletion failed");
      window.location.assign("/");
    } catch {
      setMessage(`Couldn't finish deleting your account. Some photos may already have been removed. Please retry; if the problem continues, contact ${SUPPORT_EMAIL}.`);
      setDeleting(false);
    }
  }

  const who = savedName ?? email ?? "Signed in";
  const resetLabel = isDemo ? "Reset demo" : "New inspection";
  const trialDays = daysLeft(allowance?.trialEndsAt ?? null);
  const planLabel = allowance?.tier === "trial" ? `Free trial · ${trialDays} ${trialDays === 1 ? "day" : "days"} left`
    : allowance?.tier === "solo" ? "Solo plan"
    : allowance?.tier === "pro" ? "Pro plan"
    : allowance?.tier === "inspector" ? "Inspector plan"
    : allowance?.tier === "expired" ? "Trial ended" : null;

  return (
    <div ref={rootRef} className="relative" data-testid="account-bar">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="tap flex items-center gap-2 rounded-md border border-draft bg-sheet py-1 pl-1 pr-2 text-sm hover:bg-vellum"
        data-testid="account-menu"
      >
        <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-full bg-ink text-xs font-semibold text-white">
          {who.charAt(0).toUpperCase()}
        </span>
        <span className="max-w-[9rem] truncate font-medium">{who}</span>
        <span className={`h-2 w-2 shrink-0 rounded-full ${SYNC[sync].dot}`} title={SYNC[sync].label} aria-hidden="true" />
        <span className="sr-only">{SYNC[sync].label}. Account menu</span>
        <svg viewBox="0 0 12 12" aria-hidden="true" className={`h-3 w-3 text-pencil transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>

      {open ? (
        <div
          id={panelId}
          role="region"
          aria-label="Account"
          className="absolute right-0 top-full z-30 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-draft bg-sheet p-4 text-sm shadow-raised"
        >
          <p className="font-semibold">{who}</p>
          <p className="text-xs text-pencil">{isGuest ? "Private guest workspace" : isDemo ? "Shared demo account" : email}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs" data-testid="sync-status">
            <span className={`h-2 w-2 rounded-full ${SYNC[sync].dot}`} aria-hidden="true" />
            <span className={sync === "live" ? "text-stamp" : sync === "error" ? "text-redline" : "text-pencil"}>{SYNC[sync].label}</span>
          </p>

          {member && allowance?.tier !== "guest" && allowance?.tier !== "demo" ? (
            <section aria-label="Plan" className="mt-4 border-t border-draft-soft pt-3">
              <h2 className="text-xs font-semibold">Plan</h2>
              {planLoading ? <p role="status" className="mt-1 text-xs text-pencil">Loading plan…</p> : null}
              {planLabel ? <p className="mt-1 text-sm">{planLabel}</p> : null}
              {allowance?.tier === "solo" || allowance?.tier === "pro" || allowance?.tier === "inspector" ? (
                <button type="button" disabled={billingBusy || deleting} onClick={() => void manageBilling()} className="tap mt-2 min-h-11 w-full rounded-md border border-draft px-3 py-2 text-left font-medium hover:bg-vellum disabled:opacity-50">{billingBusy ? "Opening billing…" : "Manage billing"}</button>
              ) : allowance?.tier === "trial" || allowance?.tier === "expired" ? (
                <Link href="/pricing" className="tap mt-2 flex min-h-11 items-center rounded-md border border-draft px-3 py-2 font-medium hover:bg-vellum">See plans</Link>
              ) : null}
              {planError ? <p role="alert" className="mt-2 text-xs text-pencil">{planError}{!allowance ? <button type="button" onClick={() => setPlanAttempt((v) => v + 1)} className="tap ml-1 min-h-11 underline">Try again</button> : null}</p> : null}
            </section>
          ) : null}

          <form onSubmit={(e) => void saveName(e)} className="mt-4">
            <label htmlFor="display-name" className="block text-xs font-medium">
              Your name
            </label>
            <p className="text-xs text-pencil">Avery greets you by it and signs approvals with it.</p>
            <div className="mt-1.5 flex gap-2">
              <input
                id="display-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                placeholder="Jordan Lee"
                className="tap min-w-0 flex-1 rounded-md border border-draft bg-sheet px-2 py-1.5"
              />
              <button type="submit" disabled={deleting} className="tap rounded-md border border-graphite px-3 py-1.5 font-medium hover:bg-vellum disabled:opacity-50">
                Save
              </button>
            </div>
          </form>

          <div className="mt-4 border-t border-draft-soft pt-3">
            {member ? (
              <div className="grid gap-2">
                <button
                  type="button"
                  onClick={() => { setOpen(false); setDialog("new"); }}
                  className="tap w-full rounded-md border border-ink px-3 py-1.5 text-left font-semibold text-ink hover:bg-ink-wash"
                  data-testid="new-inspection"
                >
                  New inspection…
                </button>
                <button
                  type="button"
                  onClick={() => { setOpen(false); setDialog("list"); }}
                  className="tap w-full rounded-md border border-draft px-3 py-1.5 text-left hover:bg-vellum"
                  data-testid="your-inspections"
                >
                  Your inspections
                </button>
                <Link href="/templates" className="tap flex min-h-11 items-center rounded-md border border-draft px-3 py-2 font-medium hover:bg-vellum">Templates</Link>
                {showTemplateForm ? (
                  <form noValidate onSubmit={(event) => void saveCurrentTemplate(event)} className="space-y-2 rounded-lg border border-draft p-3">
                    <label className="block text-xs font-medium">
                      Template name
                      <input autoFocus value={templateName} maxLength={60} disabled={savingTemplate} onChange={(event) => setTemplateName(event.target.value)} className="tap mt-1 min-h-11 w-full rounded-md border border-draft bg-sheet px-2 py-2 text-base" />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" disabled={savingTemplate} className="tap min-h-11 rounded-md bg-ink px-3 py-2 font-semibold text-white disabled:opacity-50">{savingTemplate ? "Saving…" : "Save template"}</button>
                      <button type="button" disabled={savingTemplate} onClick={() => { setShowTemplateForm(false); setTemplateMessage(null); }} className="tap min-h-11 rounded-md border border-draft px-3 py-2 hover:bg-vellum">Cancel</button>
                    </div>
                  </form>
                ) : <button type="button" disabled={deleting || savingTemplate} onClick={() => { setTemplateMessage(null); setShowTemplateForm(true); }} className="tap min-h-11 w-full rounded-md border border-draft px-3 py-2 text-left font-medium hover:bg-vellum">Save as template</button>}
                {templateMessage ? <p role="status" className="text-xs text-pencil">{templateMessage}</p> : null}
              </div>
            ) : confirmReset ? (
              <div data-testid="reset-confirm">
                <p className="text-xs">
                  {isDemo
                    ? "Start the demo over with a fresh inspection? Earlier inspections are kept."
                    : "Start a new inspection? The current one is kept."}
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void newInspection()}
                    disabled={deleting}
                    className="tap rounded-md bg-ink px-3 py-1.5 font-semibold text-white hover:bg-ink/90"
                    data-testid="reset-yes"
                  >
                    {isDemo ? "Reset" : "Start new"}
                  </button>
                  <button type="button" onClick={() => setConfirmReset(false)} className="tap rounded-md border border-draft px-3 py-1.5 hover:bg-vellum">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="tap w-full rounded-md border border-ink px-3 py-1.5 text-left font-semibold text-ink hover:bg-ink-wash"
                data-testid="reset-demo"
              >
                {resetLabel}
              </button>
            )}
            <button type="button" disabled={deleting} onClick={() => void signOut()} className="tap mt-2 w-full rounded-md px-3 py-1.5 text-left text-pencil hover:bg-vellum hover:text-graphite disabled:opacity-50">
              Sign out
            </button>
            {userId && !isGuest && !isDemo ? (
              confirmDelete ? (
                <form onSubmit={(e) => void deleteAccount(e)} className="mt-3 space-y-2 border-t border-draft-soft pt-3">
                  <p className="text-xs">Permanently delete your account, inspections, findings, checklists and photos? This cannot be undone.</p>
                  <label htmlFor={deleteInputId} className="block text-xs font-medium">Type DELETE to confirm</label>
                  <input
                    id={deleteInputId}
                    value={deleteText}
                    onChange={(e) => setDeleteText(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={deleting}
                    className="tap w-full rounded-md border border-draft bg-sheet px-2 py-1.5"
                  />
                  <div className="flex gap-2">
                    <button type="submit" disabled={deleteText !== "DELETE" || deleting} className="tap rounded-md bg-redline px-3 py-1.5 font-semibold text-white disabled:opacity-50">
                      {deleting ? "Deleting…" : "Permanently delete account"}
                    </button>
                    <button type="button" disabled={deleting} onClick={() => { setConfirmDelete(false); setDeleteText(""); }} className="tap rounded-md border border-draft px-3 py-1.5 hover:bg-vellum">
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button type="button" disabled={deleting} onClick={() => setConfirmDelete(true)} className="tap mt-2 w-full rounded-md px-3 py-1.5 text-left text-redline hover:bg-vellum">
                  Delete account
                </button>
              )
            ) : null}
          </div>

          {message ? (
            <p role="status" className="mt-3 text-xs text-pencil">
              {message}
            </p>
          ) : null}
        </div>
      ) : null}
      {dialog ? <InspectionsDialog mode={dialog} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}
