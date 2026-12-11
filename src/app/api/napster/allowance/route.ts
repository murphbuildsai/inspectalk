import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { getMyAccess } from "@/server/access";
import { spendLimits } from "@/server/session-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * The signed-in user's tier and voice allowance for the Avery panel and account menu (D-071, D-073).
 * A database read only; never starts a session. Local mode (no Supabase) has no plans, so it reports null.
 */
export async function GET() {
  if (!isSupabaseConfigured()) return NextResponse.json({ allowance: null }, { headers: NO_STORE });
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers: NO_STORE });
  const access = await getMyAccess(supabase);
  if (!access) return NextResponse.json({ allowance: null }, { headers: NO_STORE });
  const limits = spendLimits();
  return NextResponse.json(
    {
      allowance: {
        ...access,
        guestMinutes: limits.guestMinutes,
        trialMinutes: limits.trialMinutes,
        planMinutes: access.tier === "inspector" ? limits.inspectorMinutes : access.tier === "pro" ? limits.proMinutes : access.tier === "solo" ? limits.soloMinutes : null,
      },
    },
    { headers: NO_STORE },
  );
}
