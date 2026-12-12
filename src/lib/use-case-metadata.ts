import type { Metadata } from "next";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { findUseCase } from "@/lib/use-cases";

/** Page metadata for a use-case page (D-084): its own canonical address, title and social preview. */
const OG_IMAGE = { url: "/landing/workspace-desktop.png", width: 1440, height: 1000, alt: "The Inspectalk workspace: floor plan, checklist and Avery" };

export function metadataForUseCase(slug: string): Metadata {
  const u = findUseCase(slug);
  const url = `${SITE_URL}/${u.slug}`;
  return {
    title: u.title,
    description: u.description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: SITE_NAME, title: `${u.title} | ${SITE_NAME}`, description: u.description, images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title: `${u.title} | ${SITE_NAME}`, description: u.description, images: [OG_IMAGE.url] },
  };
}
