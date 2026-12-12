import { BrandMark } from "@/components/TitleBlock";
import { PricingAccountLink } from "@/components/PricingAccountLink";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { USE_CASES, findUseCase, type UseCase } from "@/lib/use-cases";
import { DemoButton } from "./DemoButton";

/**
 * Use-case landing page (D-084), shared by every page in src/lib/use-cases.ts. Same palette and type as the landing
 * and pricing pages. Structured data links to the homepage's app and organization by @id, so the graph stays one.
 */

function jsonLd(u: UseCase) {
  const url = `${SITE_URL}/${u.slug}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: `${u.title} | ${SITE_NAME}`,
        description: u.description,
        inLanguage: "en",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": `${SITE_URL}/#app` },
        publisher: { "@id": `${SITE_URL}/#organization` },
        primaryImageOfPage: `${SITE_URL}/landing/workspace-phone.png`,
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: u.linkLabel, item: url },
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        mainEntity: u.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };
}

const H2 = "font-drafted text-[30px] font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-4xl";
const SECONDARY_BUTTON =
  "inline-flex h-12 items-center justify-center rounded-lg border border-white/25 px-6 text-[15px] font-semibold text-white transition-colors hover:border-white/50 hover:bg-white/[0.06]";

export function UseCasePage({ slug, demoEnabled }: { slug: string; demoEnabled: boolean }) {
  const u = findUseCase(slug);
  const others = USE_CASES.filter((o) => o.slug !== u.slug);

  return (
    <div className="landing min-h-screen bg-[#081615] text-[#e8efec]" data-testid="use-case-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(u)).replace(/</g, "\\u003c") }} />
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
        {/* Hero: the phrase leads the heading and the first sentence (D-084). */}
        <section className="relative overflow-hidden">
          <div aria-hidden="true" className="landing-grid pointer-events-none absolute inset-0" />
          <div className="relative mx-auto grid max-w-[1200px] gap-12 px-5 pb-20 pt-14 sm:px-8 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-center">
            <div>
              <nav aria-label="Breadcrumb" className="text-sm text-[#6f8780]">
                <a href="/" className="hover:text-white">Inspectalk</a>
                <span aria-hidden="true"> / </span>
                <span className="text-[#9fb3ad]">{u.linkLabel}</span>
              </nav>
              <p className="mt-6 text-sm font-semibold uppercase tracking-[0.14em] text-mint">{u.audience}</p>
              <h1 className="font-drafted mt-4 max-w-[18ch] text-[40px] font-extrabold leading-[1.04] tracking-[-0.035em] text-white sm:text-[56px]">
                {u.heading}
              </h1>
              <p className="mt-6 max-w-[58ch] text-[17px] leading-relaxed text-[#a9bcb6] sm:text-lg">{u.intro}</p>
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
                <DemoButton demoEnabled={demoEnabled} />
                {u.download ? (
                  <a href={u.download.href} download className={SECONDARY_BUTTON} data-testid="checklist-download-hero">
                    {u.download.label}
                  </a>
                ) : (
                  <a href="/pricing" className={SECONDARY_BUTTON}>See pricing</a>
                )}
              </div>
              <p className="mt-4 text-sm text-[#6f8780]">
                The demo is a fictional apartment move-out with one 3-minute voice session. No email needed.
              </p>
            </div>
            <figure className="relative mx-auto w-[74%] max-w-[300px] overflow-hidden rounded-[28px] border-[6px] border-[#1b302d] bg-[#0d201e] shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9)] lg:w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/landing/workspace-phone.png" width={780} height={1688} alt="An Inspectalk checklist on a phone, with large Satisfactory, Attention and Pending buttons." className="block w-full" />
            </figure>
          </div>
        </section>

        {/* What you say and what gets recorded. */}
        <section className="border-t border-white/[0.06] bg-[#0b1c1a]">
          <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-24">
            <h2 className={H2}>Say it once. It lands in the right place.</h2>
            <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-[#a9bcb6]">
              Examples of what you might say on the walkthrough, and what Avery records in the app.
            </p>
            <ul className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.07] md:grid-cols-3">
              {u.examples.map((e) => (
                <li key={e.say} className="flex flex-col bg-[#0b1c1a] p-6 sm:p-7" data-testid="use-case-example">
                  <span className="text-xs text-[#6f8780]">You say</span>
                  <span className="mt-1 text-[15px] leading-relaxed text-white">{e.say}</span>
                  <span className="mt-6 border-t border-white/[0.07] pt-4 text-xs text-[#6f8780]">Recorded</span>
                  <span className="mt-1 flex items-start gap-2 text-[15px] text-[#cfdcd7]">
                    <span className="mt-0.5 rounded bg-mint/15 px-1.5 py-0.5 text-[11px] font-semibold text-mint">ok</span>
                    {e.recorded}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* The built-in checklist, item by item: the original detail a generic article doesn't have. */}
        <section className="border-t border-white/[0.06]">
          <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-24">
            <h2 className={H2}>The {u.template.name.toLowerCase()} checklist you start with.</h2>
            <p className="mt-5 max-w-[60ch] text-[17px] leading-relaxed text-[#a9bcb6]">{u.template.note}</p>
            <ul className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3" aria-label={`${u.template.name} template`}>
              {u.template.rooms.map((r) => (
                <li key={r.name} className="border-t border-white/[0.09] pt-5">
                  <p className="font-drafted font-bold text-white">{r.name}</p>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-[#a9bcb6]">{r.items.join(" · ")}</p>
                </li>
              ))}
            </ul>
            <p className="mt-10 text-sm text-[#8aa19a]">
              Each item is marked Satisfactory, Needs attention or Not inspected (with your reason). Findings carry a severity: cosmetic, minor, moderate or major.
            </p>
            {u.download && (
              <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl border border-mint/25 bg-mint/[0.06] p-6 sm:p-7">
                <p className="max-w-[60ch] flex-1 text-[15px] leading-relaxed text-[#cfdcd7]">{u.download.note}</p>
                <a
                  href={u.download.href}
                  download
                  className="inline-flex h-12 items-center justify-center rounded-lg bg-mint px-6 text-[15px] font-semibold text-forest transition-colors hover:bg-[#8fe6d0]"
                  data-testid="checklist-download"
                >
                  {u.download.label}
                </a>
              </div>
            )}
          </div>
        </section>

        {/* The report. */}
        <section className="border-t border-white/[0.06] bg-[#0b1c1a]">
          <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-24">
            <h2 className={H2}>What ends up in the report.</h2>
            <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-[#a9bcb6]">
              You review the report, approve it yourself, and print it or download the PDF. Avery can&apos;t approve anything.
            </p>
            <dl className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-3">
              {u.report.map((r) => (
                <div key={r.title} className="border-t border-white/[0.09] pt-6">
                  <dt className="font-drafted text-lg font-bold text-white">{r.title}</dt>
                  <dd className="mt-2 text-[15px] leading-relaxed text-[#a9bcb6]">{r.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* The plan that fits. */}
        <section className="border-t border-white/[0.06]">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-end justify-between gap-8 px-5 py-20 sm:px-8 sm:py-24">
            <div className="max-w-[56ch]">
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-mint">The plan that fits</p>
              <p className="mt-4">
                <span className="font-drafted text-3xl font-bold text-white">{u.plan.name}</span>
                <span className="ml-3 font-drafted text-3xl font-bold text-white">${u.plan.price}</span>
                <span className="text-[#a9bcb6]">/month</span>
              </p>
              <p className="mt-3 text-[17px] leading-relaxed text-[#a9bcb6]">{u.plan.text}</p>
              <p className="mt-3 text-[15px] leading-relaxed text-[#8aa19a]">
                Every new member gets a 14-day free trial of Pro with 60 voice minutes. No card needed. Manual (tap) inspecting is included in every plan.
              </p>
            </div>
            <a href="/pricing" className={SECONDARY_BUTTON}>Compare plans</a>
          </div>
        </section>

        {/* Questions, mirrored in the FAQPage JSON-LD. */}
        <section id="faq" className="border-t border-white/[0.06] bg-[#0b1c1a]">
          <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-24">
            <h2 className={H2}>Questions, answered.</h2>
            <dl className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
              {u.faq.map((f) => (
                <div key={f.q} className="border-t border-white/[0.09] pt-6">
                  <dt className="font-drafted text-lg font-bold text-white">{f.q}</dt>
                  <dd className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-[#a9bcb6]">{f.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Closing action and the other use cases. */}
        <section className="border-t border-white/[0.06]">
          <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-28">
            <h2 className="font-drafted max-w-[16ch] text-[40px] font-extrabold leading-[1.04] tracking-[-0.035em] text-white sm:text-6xl">
              Try it on your next walkthrough.
            </h2>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
              <DemoButton demoEnabled={demoEnabled} />
              <a href="/" className={SECONDARY_BUTTON}>How Inspectalk works</a>
            </div>
            <nav aria-label="Other uses" className="mt-16 border-t border-white/[0.09] pt-6">
              <p className="text-sm text-[#6f8780]">Inspectalk is also used for</p>
              <ul className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
                {others.map((o) => (
                  <li key={o.slug}>
                    <a href={`/${o.slug}`} className="text-[15px] text-mint hover:underline">{o.linkLabel}</a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-8 gap-y-3 px-5 py-8 text-sm text-[#6f8780] sm:px-8">
          <a href="/" className="flex items-center gap-2 text-[#cfdcd7] hover:text-white">
            <BrandMark className="h-5 w-5" />
            Inspectalk
          </a>
          <span>Third place, Napster API Ignite Hackathon 2026 · Built by BuiltByMurph</span>
          <a href="/pricing" className="hover:text-white">Pricing</a>
          <a href="/privacy" className="hover:text-white">Privacy</a>
          <a href="/terms" className="hover:text-white">Terms</a>
        </div>
      </footer>
    </div>
  );
}
