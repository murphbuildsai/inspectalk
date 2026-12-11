import { NextResponse } from "next/server";
import { NewInspectionInputSchema } from "@/domain/templates";
import { requireUser } from "@/server/auth";
import {
  createNewInspection,
  findTemplate,
  getOrCreateCurrentInspection,
  listInspections,
} from "@/server/inspections/service";
import { getMyAccess } from "@/server/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/** GET: the current inspection (created on first use). GET ?list=1: the caller's inspections, newest first. */
export async function GET(request: Request) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;
  try {
    if (new URL(request.url).searchParams.get("list") === "1") {
      return NextResponse.json({ inspections: await listInspections(auth.supabase, auth.user.id) }, { headers: NO_STORE });
    }
    const inspection = await getOrCreateCurrentInspection(auth.supabase, auth.user.id);
    return NextResponse.json({ inspection }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "INSPECTION_LOAD_FAILED" }, { status: 500, headers: NO_STORE });
  }
}

/**
 * POST with no body: a fresh Westbrook demo inspection (Reset demo).
 * POST { templateId, propertyName, addressLabel }: a real inspection from a template (D-072).
 * Trial and paid members only (D-073); after the trial, members keep read access to everything.
 */
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;
  const { supabase, user } = auth;

  const text = await request.text().catch(() => "");
  if (!text.trim()) {
    try {
      return NextResponse.json({ inspection: await createNewInspection(supabase, user.id) }, { headers: NO_STORE });
    } catch {
      return NextResponse.json({ error: "INSPECTION_CREATE_FAILED" }, { status: 500, headers: NO_STORE });
    }
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400, headers: NO_STORE });
  }
  const parsed = NewInspectionInputSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400, headers: NO_STORE });

  try {
    const template = await findTemplate(supabase, parsed.data.templateId);
    if (!template) return NextResponse.json({ error: "TEMPLATE_NOT_FOUND" }, { status: 404, headers: NO_STORE });

    // D-073: trial and paid members start inspections; after the trial it's read-only. Fails closed.
    const access = await getMyAccess(supabase);
    if (!access?.canStartInspections) {
      return NextResponse.json(
        {
          error: "PLAN_REQUIRED",
          message:
            access?.tier === "expired"
              ? "Your trial has ended. Your inspections and reports are still here; choose a plan to start new ones."
              : "Sign in with Google to start a 14-day free trial and inspect your own properties.",
        },
        { status: 402, headers: NO_STORE },
      );
    }

    const inspection = await createNewInspection(supabase, user.id, { template, ...parsed.data });
    return NextResponse.json({ inspection }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "INSPECTION_CREATE_FAILED" }, { status: 500, headers: NO_STORE });
  }
}
