import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkRequest } from "@/server/request-guard";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const check = checkRequest(request.headers, request.url);
  if (!check.ok) return NextResponse.json({ error: check.code }, { status: 403 });
  const supabase = await createSupabaseServerClient();
  await supabase?.auth.signOut();
  return NextResponse.json({ ok: true });
}
