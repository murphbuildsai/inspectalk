import "server-only";
import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { checkRequest } from "./request-guard";

/** Shared guard for authenticated JSON API routes (cloud mode). */
export async function requireUser(request: Request) {
  const check = checkRequest(request.headers, request.url);
  if (!check.ok) return { error: NextResponse.json({ error: check.code }, { status: 403 }) } as const;
  if (!isSupabaseConfigured()) {
    return { error: NextResponse.json({ error: "CLOUD_NOT_CONFIGURED" }, { status: 503 }) } as const;
  }
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { error: NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 }) } as const;
  return { supabase, user } as const;
}
