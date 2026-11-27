import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRequest } from "@/server/request-guard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { endSession, startSession, type SessionPrincipal } from "@/server/session-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(status: number, code: string, message: string, retryAfterSeconds?: number) {
  return NextResponse.json(
    { error: code, message },
    {
      status,
      headers: { ...NO_STORE, ...(retryAfterSeconds ? { "Retry-After": String(retryAfterSeconds) } : {}) },
    },
  );
}

/** Create a Napster WebRTC session token. Called by the Web SDK's getToken, never on page load. */
export async function POST(request: Request) {
  const check = checkRequest(request.headers, request.url);
  if (!check.ok) return errorResponse(403, check.code, "Request rejected.");

  let principal: SessionPrincipal = { kind: "local" };
  if (isSupabaseConfigured()) {
    // Cloud mode: billable sessions require a signed-in user (per-user identity + durable limits).
    const { supabase, user } = await getCurrentUser();
    if (!supabase || !user) return errorResponse(401, "AUTH_REQUIRED", "Sign in to start a session.");
    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle<{ display_name: string | null }>();
    principal = { kind: "cloud", supabase, userId: user.id, displayName: profile?.display_name ?? null };
  }

  const result = await startSession(principal);
  if (!result.ok) {
    const { status, code, message, retryAfterSeconds } = result.error;
    return errorResponse(status, code, message, retryAfterSeconds);
  }
  return NextResponse.json(
    { token: result.token, sessionRef: result.sessionRef, maxMinutes: result.maxMinutes },
    { headers: NO_STORE },
  );
}

const EndSessionSchema = z.object({ sessionRef: z.string().uuid() }).strict();

/** End a session from the backend (belt-and-braces alongside the SDK's destroy()). */
export async function DELETE(request: Request) {
  const check = checkRequest(request.headers, request.url);
  if (!check.ok) return errorResponse(403, check.code, "Request rejected.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "INVALID_INPUT", "Expected a JSON body.");
  }
  const parsed = EndSessionSchema.safeParse(body);
  if (!parsed.success) return errorResponse(400, "INVALID_INPUT", "Expected { sessionRef: uuid }.");

  const result = await endSession(parsed.data.sessionRef);
  if (!result.ok) return errorResponse(result.error.status, result.error.code, result.error.message);
  return NextResponse.json({ ended: result.ended }, { headers: NO_STORE });
}
