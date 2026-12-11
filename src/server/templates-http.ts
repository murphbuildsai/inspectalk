import "server-only";
import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { TemplateServiceError } from "@/server/inspections/service";

export function templateJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function templateFailure(error: unknown) {
  if (error instanceof TemplateServiceError) return templateJson({ error: error.code }, error.status);
  return templateJson({ error: "TEMPLATE_REQUEST_FAILED" }, 500);
}

/** Every template mutation is authenticated and fails closed on a missing or unreadable profile. */
export async function requireTemplateMember(request: Request) {
  const auth = await requireUser(request);
  if (auth.error) {
    auth.error.headers.set("Cache-Control", "no-store");
    return auth;
  }
  if (auth.user.is_anonymous) return { error: templateJson({ error: "MEMBER_ACCOUNT_REQUIRED" }, 403) } as const;
  const { data: profile, error } = await auth.supabase.from("profiles").select("is_demo").eq("id", auth.user.id).maybeSingle();
  if (error) return { error: templateJson({ error: "ACCOUNT_LOOKUP_FAILED" }, 500) } as const;
  if (!profile || profile.is_demo !== false) return { error: templateJson({ error: "MEMBER_ACCOUNT_REQUIRED" }, 403) } as const;
  return auth;
}
