import { describe, expect, it } from "vitest";
import { describeAuthError } from "@/lib/auth-errors";

describe("describeAuthError", () => {
  it("explains the Supabase built-in email hourly limit (not 'a minute')", () => {
    const msg = describeAuthError("over_email_send_rate_limit");
    expect(msg).toMatch(/2 sign-in emails per hour/);
    expect(msg).not.toMatch(/a minute/);
  });
  it("explains expired / reused links", () => {
    expect(describeAuthError("otp_expired")).toMatch(/expired or was already used/);
  });
  it("explains a link opened in another browser (PKCE)", () => {
    expect(describeAuthError("pkce_verifier_missing")).toMatch(/different browser/);
  });
  it("falls back safely for unknown codes", () => {
    expect(describeAuthError("weird_code")).toMatch(/weird_code/);
    expect(describeAuthError(null)).toMatch(/Sign-in failed/);
  });
  it.each(["provider_disabled", "oauth_provider_not_supported"])("offers email when Google is unavailable: %s", (code) => {
    expect(describeAuthError(code)).toMatch(/Google sign-in isn't available.*email link/);
  });
  it.each(["bad_oauth_callback", "bad_oauth_state"])("explains restarting an invalid OAuth attempt: %s", (code) => {
    expect(describeAuthError(code)).toMatch(/couldn't be verified.*this browser/);
  });
  it("explains connection failures without exposing upstream messages", () => {
    expect(describeAuthError("oauth_failed")).toMatch(/Couldn't connect to Google.*email link/);
  });
  it("explains missing configuration", () => {
    expect(describeAuthError("not_configured")).toBe("Sign-in isn't configured.");
  });
  it("offers another attempt after cancelled consent", () => {
    expect(describeAuthError("access_denied")).toMatch(/cancelled or denied.*Google again/);
  });
});
