/**
 * Vercel Web Analytics (D-087) loads its script and sends page views through paths that Vercel adds to the
 * deployment: `/_vercel/insights/*` and, with @vercel/analytics 2.x, a random path picked at build time and handed to
 * the app in `NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG` (`{"analytics":{"scriptSrc","eventEndpoint","viewEndpoint"}}`).
 * The auth proxy must never send those requests to /login, or signed-out visitors would not be counted.
 */
export function analyticsPathPrefixes(
  clientConfig: string | undefined = process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG,
  basePath: string | undefined = process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_BASEPATH,
): string[] {
  const prefixes = new Set<string>(["/_vercel/"]);
  const add = (path: unknown) => {
    if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return;
    const dir = path.endsWith("/") ? path : path.slice(0, path.lastIndexOf("/") + 1);
    if (dir.length > 1) prefixes.add(dir);
  };

  if (basePath) add(`${basePath.replace(/\/+$/, "")}/`);
  if (clientConfig) {
    try {
      const analytics = (JSON.parse(clientConfig) as { analytics?: Record<string, unknown> }).analytics;
      if (analytics) for (const key of ["scriptSrc", "eventEndpoint", "viewEndpoint"]) add(analytics[key]);
    } catch {
      // Not JSON: only the fixed /_vercel/ path is known.
    }
  }
  return [...prefixes];
}

export function isAnalyticsPath(path: string, prefixes: string[] = analyticsPathPrefixes()): boolean {
  return prefixes.some((prefix) => path.startsWith(prefix));
}
