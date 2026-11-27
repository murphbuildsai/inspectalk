import { NextResponse } from "next/server";
import { z } from "zod";
import { ApplyRequestSchema } from "@/domain/backend";
import { requireUser } from "@/server/auth";
import { applyInspectionOperation } from "@/server/inspections/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IdSchema = z.string().uuid();

/** Apply one inspection operation server-side (same engine as local mode). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;

  const { id } = await params;
  if (!IdSchema.safeParse(id).success) return NextResponse.json({ kind: "error", code: "INVALID_ID", message: "Invalid inspection id." }, { status: 400 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ kind: "error", code: "INVALID_INPUT", message: "Expected JSON." }, { status: 400 });
  }
  const parsed = ApplyRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ kind: "error", code: "INVALID_INPUT", message: "Invalid operation request." }, { status: 400 });
  }

  try {
    const response = await applyInspectionOperation(auth.supabase, id, parsed.data);
    return NextResponse.json(response, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ kind: "error", code: "INTERNAL_ERROR", message: "Unexpected server error." }, { status: 500 });
  }
}
