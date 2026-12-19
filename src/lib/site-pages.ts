import type { Metadata } from "next";
import { SITE_NAME, SITE_URL } from "@/lib/site";

/**
 * The FAQ and Contact pages (D-088): their addresses, the support address and the footer links every public
 * page shares, so a new page is linked everywhere at once.
 */
export const SUPPORT_EMAIL = "support@inspectalk.app";

/** Topics on the Contact page form (D-091). */
export const CONTACT_TOPICS = ["Support", "Bug report", "Billing", "Feedback", "Business inquiry"] as const;

export const INFO_PAGE_PATHS = ["/faq", "/contact"];

export const FOOTER_LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
];

/** The founder, linked by @id from the homepage's organizations. */
export const FOUNDER_ID = `${SITE_URL}/#billy-murphy`;

export const SUPPORT_CONTACT_POINT = {
  "@type": "ContactPoint",
  contactType: "customer support",
  email: SUPPORT_EMAIL,
  url: `${SITE_URL}/contact`,
  availableLanguage: "English",
};

const OG_IMAGE = { url: "/landing/workspace-desktop.png", width: 1440, height: 1000, alt: "The Inspectalk workspace: floor plan, checklist and Avery" };

/** Own canonical, title and social preview for an info page (the root layout's canonical is "/"). */
export function metadataForInfoPage(path: string, title: string, description: string): Metadata {
  const url = `${SITE_URL}${path}`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: SITE_NAME, title, description, images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
  };
}

/** WebPage-type node plus breadcrumb for an info page, linked to the homepage graph by @id. */
export function infoPageGraph(path: string, type: string, name: string, description: string, extra: Record<string, unknown> = {}) {
  const url = `${SITE_URL}${path}`;
  return [
    {
      "@type": type,
      "@id": `${url}#webpage`,
      url,
      name,
      description,
      inLanguage: "en",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#app` },
      publisher: { "@id": `${SITE_URL}/#organization` },
      breadcrumb: { "@id": `${url}#breadcrumb` },
      ...extra,
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${url}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name, item: url },
      ],
    },
  ];
}
