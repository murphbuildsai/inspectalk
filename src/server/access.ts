import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { spendLimits } from "./session-service";

/** Tiers (D-073). The database decides (public.my_access); this only reads its answer. */
export const TierSchema = z.enum(["guest", "demo", "trial", "solo", "pro", "inspector", "expired"]);
export type Tier = z.infer<typeof TierSchema>;

const AccessRowSchema = z.object({
  tier: TierSchema,
  used_minutes: z.number().int().nonnegative(),
  remaining_minutes: z.number().int().nonnegative().nullable(),
  session_minutes: z.number().int().positive(),
  can_start_inspections: z.boolean(),
  trial_ends_at: z.string().nullable(),
  period_end: z.string().nullable(),
});

export type Access = {
  tier: Tier;
  usedMinutes: number;
  remainingMinutes: number | null;
  sessionMinutes: number;
  canStartInspections: boolean;
  trialEndsAt: string | null;
  periodEnd: string | null;
};

/** The caller's access, or null if the database couldn't answer (callers fail closed for paid actions). */
export async function getMyAccess(supabase: SupabaseClient): Promise<Access | null> {
  const limits = spendLimits();
  const { data, error } = await supabase.rpc("my_access", {
    p_guest_minutes: Math.min(limits.guestMinutes, limits.maxMinutes),
    p_trial_minutes: limits.trialMinutes,
    p_solo_minutes: limits.soloMinutes,
    p_pro_minutes: limits.proMinutes,
    p_member_session_minutes: limits.memberSessionMinutes,
    p_inspector_minutes: limits.inspectorMinutes,
    p_paid_session_minutes: limits.paidSessionMinutes,
  });
  const parsed = AccessRowSchema.safeParse(Array.isArray(data) ? data[0] : data);
  if (error || !parsed.success) return null;
  const r = parsed.data;
  return {
    tier: r.tier,
    usedMinutes: r.used_minutes,
    remainingMinutes: r.remaining_minutes,
    sessionMinutes: r.session_minutes,
    canStartInspections: r.can_start_inspections,
    trialEndsAt: r.trial_ends_at,
    periodEnd: r.period_end,
  };
}
