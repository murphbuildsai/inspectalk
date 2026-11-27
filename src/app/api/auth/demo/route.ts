import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkRequest } from "@/server/request-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * One-click sign-in to the seeded demo account (D-023). The demo password never leaves
 * the server. Disabled unless SITESCRIBE_DEMO_ENABLED=true.
 */
export async function POST(request: Request) {
  const check = checkRequest(request.headers, request.url);
  if (!check.ok) return NextResponse.json({ error: check.code }, { status: 403 });
  if (process.env.SITESCRIBE_DEMO_ENABLED !== "true") {
    return NextResponse.json({ error: "DEMO_DISABLED" }, { status: 403 });
  }
  const email = process.env.SITESCRIBE_DEMO_EMAIL?.trim();
  const password = process.env.SITESCRIBE_DEMO_PASSWORD;
  const supabase = await createSupabaseServerClient();
  if (!supabase || !email || !password) {
    return NextResponse.json({ error: "DEMO_NOT_CONFIGURED" }, { status: 503 });
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return NextResponse.json({ error: "DEMO_SIGN_IN_FAILED" }, { status: 502 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
