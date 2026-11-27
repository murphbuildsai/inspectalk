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
  // Trim: a value pasted into a hosting dashboard often picks up a trailing space or line break.
  const password = process.env.SITESCRIBE_DEMO_PASSWORD?.trim();
  const supabase = await createSupabaseServerClient();
  if (!supabase || !email || !password) {
    return NextResponse.json({ error: "DEMO_NOT_CONFIGURED" }, { status: 503 });
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    // Supabase's reason code only (e.g. invalid_credentials, over_request_rate_limit): never the email or password.
    const reason = typeof error.code === "string" && /^[a-z_]{1,40}$/.test(error.code) ? error.code : `status_${error.status ?? "unknown"}`;
    console.error(`[demo sign-in] rejected by Supabase: ${reason}`);
    return NextResponse.json({ error: "DEMO_SIGN_IN_FAILED", reason }, { status: 502 });
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
