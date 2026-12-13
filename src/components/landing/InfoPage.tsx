import type { ReactNode } from "react";
import { BrandMark } from "@/components/TitleBlock";
import { PricingAccountLink } from "@/components/PricingAccountLink";
import { SiteFooterLinks } from "./SiteFooterLinks";

/**
 * Shell for the FAQ, About and Contact pages (D-088): same palette and type as the landing and use-case pages, a
 * breadcrumb, one H1 and the shared footer links. `jsonLd` is the page's own structured data.
 */
export function InfoPage({ crumb, eyebrow, title, intro, jsonLd, children, testId }: {
  crumb: string;
  eyebrow: string;
  title: string;
  intro: ReactNode;
  jsonLd: object;
  children: ReactNode;
  testId: string;
}) {
  return (
    <div className="landing min-h-screen bg-[#081615] text-[#e8efec]" data-testid={testId}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded focus:bg-mint focus:px-3 focus:py-2 focus:text-forest">
        Skip to content
      </a>

      <header className="border-b border-white/[0.06]">
        <nav aria-label="Main" className="mx-auto flex max-w-[1200px] items-center gap-6 px-5 py-5 sm:px-8">
          <a href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-7 w-7" />
            <span className="font-drafted text-[16px] font-bold text-white">Inspectalk</span>
          </a>
          <a href="/pricing" className="ml-auto inline-flex min-h-11 items-center text-sm text-[#9fb3ad] hover:text-white">Pricing</a>
          <PricingAccountLink />
        </nav>
      </header>

      <main id="main">
        <section className="relative overflow-hidden">
          <div aria-hidden="true" className="landing-grid pointer-events-none absolute inset-0" />
          <div className="relative mx-auto max-w-[1200px] px-5 pb-16 pt-14 sm:px-8 sm:pt-20">
            <nav aria-label="Breadcrumb" className="text-sm text-[#6f8780]">
              <a href="/" className="hover:text-white">Inspectalk</a>
              <span aria-hidden="true"> / </span>
              <span className="text-[#9fb3ad]">{crumb}</span>
            </nav>
            <p className="mt-6 text-sm font-semibold uppercase tracking-[0.14em] text-mint">{eyebrow}</p>
            <h1 className="font-drafted mt-4 max-w-[20ch] text-[40px] font-extrabold leading-[1.04] tracking-[-0.035em] text-white sm:text-[56px]">
              {title}
            </h1>
            <div className="mt-6 max-w-[60ch] text-[17px] leading-relaxed text-[#a9bcb6] sm:text-lg">{intro}</div>
          </div>
        </section>
        {children}
      </main>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-8 gap-y-3 px-5 py-8 text-sm text-[#6f8780] sm:px-8">
          <a href="/" className="flex items-center gap-2 text-[#cfdcd7] hover:text-white">
            <BrandMark className="h-5 w-5" />
            Inspectalk
          </a>
          <span>Third place, Napster API Ignite Hackathon 2026 · Built by BuiltByMurph</span>
          <SiteFooterLinks />
        </div>
      </footer>
    </div>
  );
}

export const INFO_H2 = "font-drafted text-[30px] font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-4xl";
export const INFO_SECTION = "border-t border-white/[0.06]";
export const INFO_INNER = "mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-24";
export const PRIMARY_BUTTON =
  "inline-flex h-12 items-center justify-center rounded-lg bg-mint px-6 text-[15px] font-semibold text-forest transition-colors hover:bg-[#8fe6d0]";
export const SECONDARY_BUTTON =
  "inline-flex h-12 items-center justify-center rounded-lg border border-white/25 px-6 text-[15px] font-semibold text-white transition-colors hover:border-white/50 hover:bg-white/[0.06]";
