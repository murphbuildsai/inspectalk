import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkRequest } from "@/server/request-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Supabase's reason code only (e.g. invalid_credentials, anonymous_provider_disabled): never an email or password. */
function reasonOf(error: { code?: unknown; status?: number }) {
  return typeof error.code === "string" && /^[a-z_]{1,40}$/.test(error.code) ? error.code : `status_${error.status ?? "unknown"}`;
}

/**
 * "Try the demo" (D-023, D-064). Each visitor gets a private guest workspace through Supabase anonymous sign-in, so
 * demo users never share or reset each other's inspection. If anonymous sign-ins aren't turned on in Supabase, it falls
 * back to the shared seeded demo account. The demo password never leaves the server. Disabled unless
 * SITESCRIBE_DEMO_ENABLED=true. Spend stays bounded by the global daily session cap.
 */
export async function POST(request: Request) {
  const check = checkRequest(request.headers, request.url);
  if (!check.ok) return NextResponse.json({ error: check.code }, { status: 403 });
  if (process.env.SITESCRIBE_DEMO_ENABLED !== "true") {
    return NextResponse.json({ error: "DEMO_DISABLED" }, { status: 403 });
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "DEMO_NOT_CONFIGURED" }, { status: 503 });

  const guest = await supabase.auth.signInAnonymously();
  if (!guest.error) return NextResponse.json({ ok: true, workspace: "guest" }, { headers: { "Cache-Control": "no-store" } });
  console.error(`[demo sign-in] guest workspace unavailable: ${reasonOf(guest.error)}; using the shared demo account`);

  const email = process.env.SITESCRIBE_DEMO_EMAIL?.trim();
  // Trim: a value pasted into a hosting dashboard often picks up a trailing space or line break.
  const password = process.env.SITESCRIBE_DEMO_PASSWORD?.trim();
  if (!email || !password) return NextResponse.json({ error: "DEMO_NOT_CONFIGURED" }, { status: 503 });
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const reason = reasonOf(error);
    console.error(`[demo sign-in] rejected by Supabase: ${reason}`);
    return NextResponse.json({ error: "DEMO_SIGN_IN_FAILED", reason }, { status: 502 });
  }
  return NextResponse.json({ ok: true, workspace: "shared" }, { headers: { "Cache-Control": "no-store" } });
}
