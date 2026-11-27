/**
 * Request-level protections for credit-consuming endpoints (Phase 1, local dev).
 * Before any public deployment these must be replaced by real authentication —
 * see docs/ARCHITECTURE.md "Required before public deployment".
 */

export const REQUIRED_CLIENT_HEADER = "x-sitescribe-client";
export const REQUIRED_CLIENT_HEADER_VALUE = "sitescribe-web";

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

export type RequestCheck = { ok: true } | { ok: false; code: "FORBIDDEN_ORIGIN" | "LOCAL_ONLY" | "MISSING_CLIENT_HEADER" };

export function checkRequest(headers: Headers, requestUrl: string): RequestCheck {
  const url = new URL(requestUrl);
  const host = headers.get("host") ?? url.host;
  const hostname = host.replace(/:\d+$/, "");

  // Phase 1: billable endpoints only answer on a local development host.
  if (!LOCAL_HOSTNAMES.has(hostname)) return { ok: false, code: "LOCAL_ONLY" };

  // A custom header forces a CORS preflight for any cross-origin caller; we never answer one.
  if (headers.get(REQUIRED_CLIENT_HEADER) !== REQUIRED_CLIENT_HEADER_VALUE) {
    return { ok: false, code: "MISSING_CLIENT_HEADER" };
  }

  const origin = headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== host) return { ok: false, code: "FORBIDDEN_ORIGIN" };
    } catch {
      return { ok: false, code: "FORBIDDEN_ORIGIN" };
    }
  }
  const fetchSite = headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return { ok: false, code: "FORBIDDEN_ORIGIN" };

  return { ok: true };
}
