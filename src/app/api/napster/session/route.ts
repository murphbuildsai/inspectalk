import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRequest, isLocalHost } from "@/server/request-guard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { propertyOf } from "@/domain/property";
import { getOrCreateCurrentInspection } from "@/server/inspections/service";
import { endSession, heartbeatSession, startSession, type SessionPrincipal } from "@/server/session-service";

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

  // Local mode (no Supabase, no sign-in) is for development only: never on a deployed host (D-056).
  if (!isSupabaseConfigured() && !isLocalHost(request.headers, request.url)) {
    return errorResponse(403, "SIGN_IN_NOT_CONFIGURED", "Sign-in isn't configured on this deployment.");
  }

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
    // Avery greets with the property being inspected (D-072). A failed lookup only loses the greeting detail.
    const property = await getOrCreateCurrentInspection(supabase, user.id)
      .then((inspection) => {
        const p = propertyOf(inspection);
        return { name: p.name, isFictional: p.isFictional };
      })
      .catch(() => null);
    principal = { kind: "cloud", supabase, userId: user.id, displayName: profile?.display_name ?? null, property };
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

// Local dev uses a random UUID; cloud mode uses the session's usage-row id (D-055).
const EndSessionSchema = z.object({ sessionRef: z.union([z.string().uuid(), z.string().regex(/^[1-9]\d{0,17}$/)]) }).strict();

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

  let principal: SessionPrincipal = { kind: "local" };
  if (isSupabaseConfigured()) {
    const { supabase, user } = await getCurrentUser();
    if (!supabase || !user) return errorResponse(401, "AUTH_REQUIRED", "Sign in to end a session.");
    principal = { kind: "cloud", supabase, userId: user.id, displayName: null };
  }
  const result = await endSession(parsed.data.sessionRef, principal);
  if (!result.ok) return errorResponse(result.error.status, result.error.code, result.error.message);
  return NextResponse.json({ ended: result.ended }, { headers: NO_STORE });
}

/** Heartbeat while Avery is live (D-073). { live: false } tells the app the session is already over. */
export async function PATCH(request: Request) {
  const check = checkRequest(request.headers, request.url);
  if (!check.ok) return errorResponse(403, check.code, "Request rejected.");
  const parsed = EndSessionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "INVALID_INPUT", "Expected { sessionRef }.");
  let principal: SessionPrincipal = { kind: "local" };
  if (isSupabaseConfigured()) {
    const { supabase, user } = await getCurrentUser();
    if (!supabase || !user) return errorResponse(401, "AUTH_REQUIRED", "Sign in to continue the session.");
    principal = { kind: "cloud", supabase, userId: user.id, displayName: null };
  }
  const result = await heartbeatSession(parsed.data.sessionRef, principal);
  if (!result.ok) return errorResponse(result.error.status, result.error.code, result.error.message);
  return NextResponse.json({ live: result.live }, { headers: NO_STORE });
}
