import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { IBM_Plex_Mono, Inter, Manrope } from "next/font/google";
import "@touchcastllc/napster-companion-api/styles";
import "./globals.css";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";

// D-063: Manrope for headings, Inter for interface text, IBM Plex Mono for ids and times.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-manrope", display: "swap" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "Inspectalk",
    "voice inspection app",
    "AI property inspection",
    "move-out inspection app",
    "home inspection software",
    "hands-free inspection report",
  ],
  alternates: { canonical: "/" },
  // Public pages are indexable; the login page opts out on its own (see login/page.tsx), and signed-out visits to app-only addresses are sent there.
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    url: "/",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [{ url: "/landing/workspace-desktop.png", width: 1440, height: 1000, alt: "The Inspectalk workspace: floor plan, checklist and Avery" }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/landing/workspace-desktop.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${manrope.variable} ${plexMono.variable}`}>
      <body className="min-h-screen antialiased">
        {children}
        {/* D-087: Vercel Web Analytics, cookieless page-view counts on the deployed site. */}
        <Analytics />
      </body>
    </html>
  );
}
