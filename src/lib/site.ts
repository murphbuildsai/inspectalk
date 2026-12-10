/**
 * Public address of the site, for canonical links, the sitemap and social previews.
 * Set NEXT_PUBLIC_SITE_URL (e.g. https://inspectalk.app) once the custom domain is live; until then
 * this falls back to Vercel's production hostname, then to inspectalk.vercel.app.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel}`;
  return "https://inspectalk.vercel.app";
}

export const SITE_URL = resolveSiteUrl();
export const SITE_NAME = "Inspectalk";
export const SITE_TITLE = "Inspectalk: AI voice inspection app for property and move-out inspections";
export const SITE_DESCRIPTION =
  "Inspectalk is a hands-free, voice-first property inspection app. Talk through each room and Avery, your AI inspection assistant, records findings, checks off the checklist and drafts a report you approve.";
