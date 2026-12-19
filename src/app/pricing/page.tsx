import type { Metadata } from "next";
import { BrandMark } from "@/components/TitleBlock";
import { PricingAccountLink } from "@/components/PricingAccountLink";
import { PricingPlans } from "@/components/PricingPlans";
import { SiteFooterLinks } from "@/components/landing/SiteFooterLinks";
import { SITE_URL } from "@/lib/site";
import { SUPPORT_EMAIL } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Start a 14-day free trial of Inspectalk Pro, no card needed. Solo is $19/month; Pro is $79/month; Inspector is $179/month. Every plan includes manual inspecting and report PDF.",
  alternates: { canonical: `${SITE_URL}/pricing` },
};

const FAQ = [
  { q: "How does the free trial work?", a: "Every new member gets a 14-day free trial of Pro, with 60 voice minutes during the trial. No card needed." },
  { q: "What is included in Solo, Pro and Inspector?", a: "Solo is $19/month with 150 voice minutes per month. Pro is $79/month with 600 voice minutes per month. Inspector is $179/month with 2,000 voice minutes per month. On every plan you can use your minutes however you like: one long inspection or many short ones, in sessions up to 4 hours. All plans include unlimited inspections, all templates including your own, report PDF, and manual (tap) inspecting." },
  { q: "Which plan is right for me?", a: "Solo is for landlords doing a few move-ins/move-outs a month. Pro is for property managers, sized for roughly 8-13 apartment move-outs a month. Inspector is for home inspectors, sized for about 13 full home inspections a month." },
  { q: "How long can a voice session last?", a: "On paid plans a session runs until your minutes run out, up to 4 hours per session. Free trial sessions last up to 30 minutes. If your device turns off or loses connection, the session ends within about two minutes and only the time used is counted." },
  { q: "What happens after the trial if I don't choose a plan?", a: "Your account becomes read-only. You can still sign in, view and download all past reports, and your templates stay. Starting new inspections and talking to Avery need a plan." },
  { q: "Can I inspect manually?", a: "Yes. Manual (tap) inspecting is included in every plan." },
  { q: "Can I cancel my plan?", a: "Yes. Cancel anytime in the billing portal." },
];

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
};

function PlanDetails({ name, price, minutes, sessionLimit, tagline }: { name: "Solo" | "Pro" | "Inspector"; price: number; minutes: number; sessionLimit: string; tagline: string }) {
  return (
    <>
      <h2 className="font-drafted text-2xl font-bold text-white">{name}</h2>
      <p className="mt-2 text-sm text-mint">{tagline}</p>
      <p className="mt-6"><span className="font-drafted text-5xl font-bold tracking-tight text-white">${price}</span><span className="text-[#a9bcb6]">/month</span></p>
      <ul className="mt-6 space-y-3 text-[#cfdcd7]">
        <li className="font-semibold text-white">{minutes.toLocaleString("en-US")} voice minutes per month</li>
        <li>{sessionLimit}</li>
        <li>Unlimited inspections</li>
        <li>All templates, including your own</li>
        <li>Report PDF</li>
        <li>Manual (tap) inspecting included</li>
      </ul>
    </>
  );
}

export default function PricingPage() {
  return (
    <div className="landing min-h-screen bg-[#081615] text-[#e8efec]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }} />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded focus:bg-mint focus:px-3 focus:py-2 focus:text-forest">Skip to content</a>
      <header className="border-b border-white/[0.06]">
        <nav aria-label="Main" className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
          <a href="/" className="flex items-center gap-2.5 font-drafted text-xl font-bold text-white"><BrandMark className="h-7 w-7" /> Inspectalk</a>
          <PricingAccountLink />
        </nav>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-5 py-16 sm:px-8 sm:py-24">
        <h1 className="font-drafted text-4xl font-bold tracking-tight text-white sm:text-6xl">A plan for your inspections.</h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#a9bcb6]">Solo is $19/month, Pro is $79/month, and Inspector is $179/month. Every new member gets a 14-day free trial of Pro. No card needed. Includes 60 voice minutes during the trial.</p>
        <section aria-label="Plans" className="mt-12">
          <PricingPlans
            solo={<PlanDetails name="Solo" price={19} minutes={150} sessionLimit="Use your minutes however you like, in sessions up to 4 hours" tagline="For landlords." />}
            pro={<PlanDetails name="Pro" price={79} minutes={600} sessionLimit="Use your minutes however you like, in sessions up to 4 hours" tagline="For property managers." />}
            inspector={<PlanDetails name="Inspector" price={179} minutes={2000} sessionLimit="Use your minutes however you like, in sessions up to 4 hours" tagline="For home inspectors." />}
          />
          <p className="mt-6 text-sm text-[#a9bcb6]">Cancel anytime in the billing portal.</p>
        </section>
        <section className="mt-10 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-white/15 p-6 sm:p-8">
          <h2 className="font-drafted text-xl font-bold text-white">Enterprise / teams</h2>
          <a href={`mailto:${SUPPORT_EMAIL}?subject=Inspectalk%20for%20teams`} className="inline-flex min-h-12 items-center rounded-lg border border-white/25 px-6 text-sm font-semibold text-white hover:bg-white/[0.06]">Contact us</a>
        </section>
        <section aria-labelledby="faq-heading" className="mt-20">
          <h2 id="faq-heading" className="font-drafted text-3xl font-bold text-white">Questions, answered.</h2>
          <dl className="mt-10 space-y-8">
            {FAQ.map((f) => <div key={f.q} className="border-t border-white/10 pt-6"><dt className="font-drafted text-lg font-bold text-white">{f.q}</dt><dd className="mt-2 max-w-3xl leading-relaxed text-[#a9bcb6]">{f.a}</dd></div>)}
          </dl>
        </section>
      </main>
      <footer className="border-t border-white/[0.06]">
        <nav aria-label="Legal" className="mx-auto flex max-w-5xl flex-wrap gap-6 px-5 py-8 text-sm text-[#a9bcb6] sm:px-8">
          <a href="/" className="hover:text-white">Inspectalk</a><SiteFooterLinks />
        </nav>
      </footer>
    </div>
  );
}
