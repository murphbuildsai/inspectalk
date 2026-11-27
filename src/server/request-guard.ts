/**
 * Request-level protections for credit-consuming endpoints. Authentication and the Postgres spend caps
 * (D-055) do the real protecting; this rejects other hosts and cross-site callers before any of that runs.
 */

export const REQUIRED_CLIENT_HEADER = "x-sitescribe-client";
export const REQUIRED_CLIENT_HEADER_VALUE = "sitescribe-web";

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

export type RequestCheck = { ok: true } | { ok: false; code: "FORBIDDEN_ORIGIN" | "HOST_NOT_ALLOWED" | "MISSING_CLIENT_HEADER" };

/** Hostname without port, lowercased. */
function hostnameOf(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, "");
}

/**
 * Hosts allowed to serve billable endpoints (D-056): local development, this Vercel deployment's own
 * system hostnames (VERCEL_URL, VERCEL_BRANCH_URL, VERCEL_PROJECT_PRODUCTION_URL), and any hosts listed in
 * SITESCRIBE_ALLOWED_HOSTS (comma-separated, e.g. a custom domain).
 */
export function allowedHostnames(env: Record<string, string | undefined> = process.env): Set<string> {
  const hosts = new Set(LOCAL_HOSTNAMES);
  for (const name of ["VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"]) {
    const value = env[name];
    if (value) hosts.add(hostnameOf(value));
  }
  for (const value of (env.SITESCRIBE_ALLOWED_HOSTS ?? "").split(",")) {
    if (value.trim()) hosts.add(hostnameOf(value));
  }
  return hosts;
}

export function isLocalHost(headers: Headers, requestUrl: string): boolean {
  return LOCAL_HOSTNAMES.has(hostnameOf(headers.get("host") ?? new URL(requestUrl).host));
}

export function checkRequest(
  headers: Headers,
  requestUrl: string,
  env: Record<string, string | undefined> = process.env,
): RequestCheck {
  const url = new URL(requestUrl);
  const host = headers.get("host") ?? url.host;

  if (!allowedHostnames(env).has(hostnameOf(host))) return { ok: false, code: "HOST_NOT_ALLOWED" };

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
