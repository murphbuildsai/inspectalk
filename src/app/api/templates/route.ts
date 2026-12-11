import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { listTemplates } from "@/server/inspections/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET: built-in templates plus the caller's own (D-072). */
export async function GET(request: Request) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;
  return NextResponse.json(await listTemplates(auth.supabase), { headers: { "Cache-Control": "no-store" } });
}
