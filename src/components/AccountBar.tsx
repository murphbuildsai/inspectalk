"use client";

import { useState } from "react";
import { z } from "zod";
import { InspectionSchema } from "@/domain/schemas";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { CLIENT_HEADER } from "@/napster/avery-session";
import type { LiveSyncStatus } from "./use-live-sync";

const NameSchema = z.string().trim().min(1).max(60);

export function AccountBar({
  email,
  initialName,
  userId,
  isDemo,
  sync,
}: {
  email: string | null;
  initialName: string | null;
  userId: string | null;
  isDemo: boolean;
  sync: LiveSyncStatus;
}) {
  const [name, setName] = useState(initialName ?? "");
  const [savedName, setSavedName] = useState(initialName);
  const [message, setMessage] = useState<string | null>(null);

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

  const syncLabel = { off: "Sync off", connecting: "Connecting sync…", live: "Live sync on", error: "Sync error" }[sync];

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-gray-200 bg-white px-3 py-2 text-xs" data-testid="account-bar">
      <span className="font-medium text-gray-800">{savedName ?? email ?? "Signed in"}</span>
      {isDemo ? <span className="rounded bg-violet-100 px-1.5 py-0.5 text-violet-800">Demo account</span> : null}
      <span className={sync === "live" ? "text-teal-700" : sync === "error" ? "text-red-700" : "text-gray-500"} data-testid="sync-status">
        ● {syncLabel}
      </span>
      <form onSubmit={(e) => void saveName(e)} className="flex items-center gap-1">
        <label htmlFor="display-name" className="text-gray-500">
          Your name
        </label>
        <input
          id="display-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="Jordan Lee"
          className="w-32 rounded border border-gray-300 px-2 py-1"
        />
        <button type="submit" className="rounded border border-gray-300 px-2 py-1 hover:bg-gray-50">
          Save
        </button>
      </form>
      <button type="button" onClick={() => void newInspection()} className="rounded border border-gray-300 px-2 py-1 hover:bg-gray-50">
        New inspection
      </button>
      <button type="button" onClick={() => void signOut()} className="ml-auto rounded border border-gray-300 px-2 py-1 hover:bg-gray-50">
        Sign out
      </button>
      {message ? <span role="status" className="w-full text-gray-600">{message}</span> : null}
    </div>
  );
}
