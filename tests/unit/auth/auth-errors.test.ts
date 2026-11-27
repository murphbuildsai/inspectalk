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
});
