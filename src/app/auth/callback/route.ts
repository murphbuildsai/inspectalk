import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { registerTrialNetwork } from "@/server/trial-guard";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set<EmailOtpType>(["email", "magiclink", "signup", "invite", "recovery", "email_change"]);

/**
 * Magic-link landing. Supports both:
 *  - token_hash + type (recommended email template; works in ANY browser/device), and
 *  - PKCE ?code= (default template; only works in the browser that requested the link).
 * Errors are forwarded to /login as a short code (never raw messages).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const toLogin = (code: string) =>
    NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(code.replace(/[^a-z_]/gi, "").slice(0, 40))}`, url.origin));

  const upstreamError = url.searchParams.get("error_code") ?? url.searchParams.get("error");
  if (upstreamError) return toLogin(upstreamError);

  const supabase = await createSupabaseServerClient();
  if (!supabase) return toLogin("not_configured");

  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");

  if (tokenHash && type && ALLOWED_TYPES.has(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return toLogin(error.code ?? "otp_expired");
    await registerTrialNetwork(supabase, request.headers); // D-075: max 3 new trials per network per day
    return NextResponse.redirect(new URL("/", url.origin));
  }
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await registerTrialNetwork(supabase, request.headers); // D-075: max 3 new trials per network per day
      return NextResponse.redirect(new URL("/", url.origin));
    }
    const missingVerifier = /code verifier|code_verifier/i.test(error.message);
    return toLogin(missingVerifier ? "pkce_verifier_missing" : (error.code ?? "otp_expired"));
  }
  return toLogin("link");
}
