import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { createNewInspection, getOrCreateCurrentInspection } from "@/server/inspections/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET: the signed-in user's current open inspection (created on first use). */
export async function GET(request: Request) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;
  try {
    const inspection = await getOrCreateCurrentInspection(auth.supabase, auth.user.id);
    return NextResponse.json({ inspection }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "INSPECTION_LOAD_FAILED" }, { status: 500 });
  }
}

/** POST: start a new inspection (the previous one stays in the database). */
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;
  try {
    const inspection = await createNewInspection(auth.supabase, auth.user.id);
    return NextResponse.json({ inspection }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "INSPECTION_CREATE_FAILED" }, { status: 500 });
  }
}
