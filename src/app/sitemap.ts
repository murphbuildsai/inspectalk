import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { INFO_PAGE_PATHS } from "@/lib/site-pages";
import { USE_CASE_PATHS } from "@/lib/use-cases";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/pricing`, changeFrequency: "monthly", priority: 0.8 },
    // Use-case pages (D-084).
    ...USE_CASE_PATHS.map((path) => ({ url: `${SITE_URL}${path}`, changeFrequency: "monthly" as const, priority: 0.7 })),
    // FAQ, About and Contact (D-088).
    ...INFO_PAGE_PATHS.map((path) => ({ url: `${SITE_URL}${path}`, changeFrequency: "monthly" as const, priority: 0.5 })),
    { url: `${SITE_URL}/privacy`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE_URL}/terms`, changeFrequency: "monthly", priority: 0.3 },
  ];
}
