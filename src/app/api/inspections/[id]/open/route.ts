import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { openInspection } from "@/server/inspections/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST: make one of the caller's earlier inspections the current one (D-072). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;
  const id = z.string().uuid().safeParse((await params).id);
  if (!id.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  const ok = await openInspection(auth.supabase, id.data);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
}
