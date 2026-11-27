"use client";

import { useEffect, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { InspectionSchema } from "@/domain/schemas";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { inspectionService } from "@/services/inspection-service";

export type LiveSyncStatus = "off" | "connecting" | "live" | "error";

/**
 * Supabase Realtime subscription to this inspection's row (D-025). RLS applies, so only
 * the owner's devices receive changes. Newer versions replace local state; our own
 * writes arrive too and are ignored because their version is not newer.
 */
export function useLiveSync(inspectionId: string | null): LiveSyncStatus {
  const [status, setStatus] = useState<LiveSyncStatus>("off");

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !inspectionId) return;
    setStatus("connecting");
    let cancelled = false;
    let channel: RealtimeChannel | null = null;

    const subscribe = () =>
      supabase
        .channel(`inspection:${inspectionId}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "inspections", filter: `id=eq.${inspectionId}` },
          (payload) => {
            const row = payload.new as { version?: number; state?: unknown };
            const parsed = InspectionSchema.safeParse(row.state);
            if (!parsed.success || typeof row.version !== "number") return;
            inspectionService.replaceInspection({ ...parsed.data, id: inspectionId, version: row.version });
          },
        )
        .subscribe((s) => {
          if (cancelled) return;
          setStatus(s === "SUBSCRIBED" ? "live" : s === "CHANNEL_ERROR" || s === "TIMED_OUT" ? "error" : "connecting");
        });

    // Realtime must carry the USER's JWT, otherwise RLS filters out every row and the channel
    // looks "SUBSCRIBED" but never delivers changes (found in the Phase 2 live smoke test).
    // The SSR browser client loads its cookie session lazily, so load it explicitly first.
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      const token = data.session?.access_token;
      if (!token) {
        setStatus("error");
        return;
      }
      await supabase.realtime.setAuth(token);
      if (!cancelled) channel = subscribe();
    })();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) void supabase.realtime.setAuth(session.access_token);
    });

    return () => {
      cancelled = true;
      authListener.subscription.unsubscribe();
      if (channel) void supabase.removeChannel(channel);
      setStatus("off");
    };
  }, [inspectionId]);

  return status;
}
