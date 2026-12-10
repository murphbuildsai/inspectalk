/** Human explanations for Supabase Auth error codes seen in the sign-in flow. */
export function describeAuthError(code: string | null | undefined): string {
  switch (code) {
    case "over_email_send_rate_limit":
    case "email_rate_limit":
      return "Email limit reached. Supabase's built-in email sends only about 2 sign-in emails per hour for the whole project. Wait up to an hour, or use the demo account.";
    case "over_request_rate_limit":
      return "Too many sign-in requests. Wait a few minutes and try again.";
    case "otp_expired":
    case "link":
      return "That sign-in link has expired or was already used. Links work once; request a new one and open only the newest email.";
    case "pkce_verifier_missing":
      return "That link was opened in a different browser than the one that requested it. Open it in the same browser, or request a new link.";
    case "access_denied":
      return "Sign-in was cancelled or denied. Try Google again, or request an email link.";
    case "not_configured":
      return "Sign-in isn't configured.";
    case "provider_disabled":
    case "oauth_provider_not_supported":
      return "Google sign-in isn't available right now. Use a one-time email link instead.";
    case "bad_oauth_callback":
    case "bad_oauth_state":
      return "That Google sign-in attempt couldn't be verified. Start again in this browser, or use an email link.";
    case "oauth_failed":
      return "Couldn't connect to Google sign-in. Try again, or use a one-time email link.";
    case "email_address_invalid":
    case "validation_failed":
      return "That email address isn't accepted. Check it and try again.";
    case "signup_disabled":
    case "email_provider_disabled":
      return "Email sign-in is disabled in the Supabase project (Authentication → Providers → Email).";
    default:
      return code ? `Sign-in failed (${code}). Request a new link.` : "Sign-in failed. Request a new link.";
  }
}
