import { NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { spendLimits } from "@/server/session-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const RowSchema = z.object({
  tier: z.enum(["guest", "demo", "free", "pro"]),
  used_minutes: z.number().int().nonnegative(),
  remaining_minutes: z.number().int().nonnegative().nullable(),
});

/**
 * The signed-in user's voice allowance for the Avery panel (D-071). Free: reads the database, never
 * starts a session. Local mode (no Supabase) has no plans, so it reports null.
 */
export async function GET() {
  if (!isSupabaseConfigured()) return NextResponse.json({ allowance: null }, { headers: NO_STORE });
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers: NO_STORE });
  const limits = spendLimits();
  const { data, error } = await supabase.rpc("my_voice_allowance", {
    p_guest_minutes: limits.guestMinutes,
    p_trial_minutes: limits.trialMinutes,
  });
  const parsed = RowSchema.safeParse(Array.isArray(data) ? data[0] : data);
  if (error || !parsed.success) return NextResponse.json({ allowance: null }, { headers: NO_STORE });
  return NextResponse.json(
    {
      allowance: {
        tier: parsed.data.tier,
        usedMinutes: parsed.data.used_minutes,
        remainingMinutes: parsed.data.remaining_minutes,
        guestMinutes: limits.guestMinutes,
        trialMinutes: limits.trialMinutes,
        sessionMinutes: limits.maxMinutes,
      },
    },
    { headers: NO_STORE },
  );
}
