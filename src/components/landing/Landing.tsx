import { BrandMark } from "@/components/TitleBlock";
import { DemoButton } from "./DemoButton";
import { InstagramEmbed } from "./InstagramEmbed";
import { ReportArt, SpeakArt, StructureArt } from "./LineArt";
import { StepCard } from "./StepCard";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import { USE_CASES } from "@/lib/use-cases";

/**
 * Public landing page (D-066): what signed-out visitors see at the home address. Dark, Linear-inspired, built on the
 * app's own palette (forest, mint, porcelain). Story and copy started from the Codex landing page; the product shots
 * are real captures of the app with fictional data, and the session excerpt is quoted from a real live test.
 */


/** Sign in, as a button the same size and shape as Try the demo, outlined so the demo stays the first choice. */
const SIGN_IN_BUTTON =
  "inline-flex h-12 items-center justify-center rounded-lg border border-white/25 px-6 text-[15px] font-semibold text-white transition-colors hover:border-white/50 hover:bg-white/[0.06]";

/**
 * Quoted from two live test sessions on 2026-11-27 (05c2d136, then 652dd5b6): the inspector's words, Avery's replies and
 * her tool results. Trimmed: tool messages shortened and two further checklist calls left out.
 */
const SESSION: ({ who: "You" | "Avery"; text: string } | { tool: string; result: string })[] = [
  { who: "You", text: "Can we add the same checklist from the first bedroom to the second bedroom?" },
  { tool: "inspection_add_checklist_item", result: "Added 4 items to the Second bedroom checklist" },
  { who: "You", text: "The wall and paint is chipping, so I would say that's cosmetic. The flooring, closet and doors, windows, and blinds are okay." },
  { tool: "inspection_record_finding", result: "Recorded cosmetic finding fnd-0012 in Second bedroom" },
  { tool: "inspection_set_checklist_status", result: "Flooring in Second bedroom marked satisfactory" },
  { who: "Avery", text: "Everything's checked off now. Shall I mark the inspection ready for review? That locks it for editing." },
  { who: "You", text: "Yes." },
  { tool: "inspection_mark_ready_for_review", result: "Inspection marked ready for review and locked for editing" },
];

const STEPS = [
  {
    art: <SpeakArt />,
    title: "Speak",
    text: "Walk the unit and say what you see. Avery switches rooms, asks how bad it is, and records it. Your hands stay free for the camera.",
    example: { label: "You say", value: "“The faucet leaks at the base.”", accent: "caret" },
  },
  {
    art: <StructureArt />,
    title: "Structure",
    text: "Every finding lands on the right room and checklist item. The plan marks open findings with a redline cloud, so nothing gets missed.",
    example: { label: "Kitchen checklist", value: "Sink & faucet: Needs attention", accent: "dot" },
  },
  {
    art: <ReportArt />,
    title: "Report",
    text: "Photos, findings and the full history come together in one report. You review it, approve it and download the PDF.",
    example: { label: "Report", value: "Approved by the inspector, not by Avery" },
  },
];

/**
 * Report features (D-083), worded from what the code does: the move-in comparison (D-080) and the report details and
 * signature page (D-079). Signing happens on paper or in the member's own e-signature tool; Inspectalk doesn't e-sign.
 */
const COMPARISON_CHIPS = [
  { label: "New since move-in", tone: "bg-[#c23a2b]/25 text-[#ffb4a9]" },
  { label: "Noted at move-in", tone: "bg-[#c23a2b]/10 text-[#f2a297]" },
  { label: "Improved", tone: "bg-mint/15 text-mint" },
  { label: "No change", tone: "bg-white/[0.06] text-[#9fb3ad]" },
];

const REPORT_FEATURES = [
  {
    title: "Move-in vs move-out comparison",
    text: "On a move-out or annual inspection, pick the move-in inspection you did for that unit. The report and the PDF show each item's move-in condition beside today's, and label what changed.",
    note: "The move-in is copied when you link it, so a later edit to the move-in can't change the move-out report.",
  },
  {
    title: "A signature page in every PDF",
    text: "Rentals get landlord and tenant blocks, with a box for the tenant to agree or write why not. Home inspections get the inspector, with license number, and a client acknowledgement.",
    note: "Page one lists the inspection date, inspector, license and the people involved. Sign by hand on a printed copy or with your e-signature tool.",
  },
];

const GUARDRAILS = [
  { title: "Never invents a finding", text: "Everything is recorded as reported by you. Avery can't see the property and never says she did." },
  { title: "Can't approve her own work", text: "Approval is always a person. There is no tool that lets Avery do it." },
  { title: "Asks before anything final", text: "Removing a finding or locking the inspection needs a clear yes from you first." },
  { title: "Your key stays on the server", text: "Sessions need a sign-in and are capped per day and by your plan's voice minutes. Photos are private." },
];

const NAPSTER = [
  { name: "Omniagent", text: "Avery is a persistent agent with her own instructions, voice and face." },
  { name: "Web SDK", text: "Live video and voice in the browser, with mute, interrupt and captions." },
  { name: "Edge MCP", text: "11 allowlisted tools that change the real app, plus a live view of the inspection." },
  { name: "Memory", text: "Each inspector has their own identity, so Avery greets you by name." },
  { name: "FAQ collection", text: "Questions like “what does moderate mean?” are answered from our inspection guide." },
  { name: "Sessions API", text: "Every live test was checked against Napster's transcript and the database." },
];

/**
 * Plain-language questions and answers (D-069). Each answer stands on its own, so search and AI answer engines can
 * quote it without the rest of the page. Keep every claim true to the product; the same list feeds the FAQPage JSON-LD.
 */
const FAQ = [
  {
    q: "What is Inspectalk?",
    a: "Inspectalk (inspectalk.app) is a voice-first property inspection app. You walk each room and say what you see; Avery, an AI inspection assistant built on Napster, records each finding against the right room and checklist item and drafts a report that you review and approve.",
  },
  {
    q: "Who is Inspectalk for?",
    a: "Property managers, landlords and inspectors who do unit walkthroughs such as move-in and move-out inspections. The demo is a four-room apartment move-out inspection.",
  },
  {
    q: "Does the AI make up findings?",
    a: "No. Every finding is recorded as reported by the inspector. Avery can't see the property and never claims she did, and she has no way to approve a report: approval is always done by a person.",
  },
  {
    q: "What do I need to use Inspectalk?",
    a: "A phone, tablet or laptop with a modern web browser and a microphone. There is nothing to install. It works best on a phone or tablet while you walk the unit.",
  },
  {
    q: "Can I add photos to findings?",
    a: "Yes. You can attach up to three photos to each finding. Photos are stored privately, location data is removed, and they appear in the report and the PDF.",
  },
  {
    q: "How do I get the inspection report?",
    a: "When every checklist item is done, the inspection is marked ready for review. You review the report, approve it yourself, and print it or download it as a PDF. Every change is kept in an audit trail.",
  },
  {
    q: "Can I compare a move-out inspection with the move-in?",
    a: "Yes. On a move-out or annual inspection, choose one of your move-in inspections on the Report tab. The report and PDF then show each item's move-in condition beside today's and label it New since move-in, Noted at move-in, Improved or No change. The move-in results are copied when you link them, so later edits to the move-in don't change the move-out report.",
  },
  {
    q: "Can the inspection report be signed?",
    a: "Yes. Every PDF ends with a signature page. Rental inspections have landlord or manager and tenant blocks with printed name, signature and date lines, plus a box for the tenant to agree with the report or give reasons. Home inspections have the inspector, with license number, and a client acknowledgement. Sign by hand on a printed copy or with your own e-signature tool.",
  },
  {
    q: "Is Inspectalk free to try?",
    a: "Yes. Choose Try the demo on inspectalk.app to get a private demo workspace without an email address, including one 3-minute voice session with Avery. Signing in with Google starts a 14-day free trial of Pro with 60 voice minutes. No card needed.",
  },
  {
    q: "Who built Inspectalk?",
    a: "Inspectalk was built by BuiltByMurph for the Napster API Ignite Hackathon 2026, where it placed third.",
  },
];

/**
 * Structured data (D-081) so search engines learn that "Inspectalk" is a real brand and app, not a typo for another
 * word. One linked graph: the site, the homepage, the app, the Inspectalk brand and BuiltByMurph as its maker.
 * Prices must match the pricing page (src/app/pricing/page.tsx); no ratings or reviews until real ones exist.
 */
const PLANS = [
  { name: "Solo", price: 19, text: "150 voice minutes per month" },
  { name: "Pro", price: 79, text: "600 voice minutes per month" },
  { name: "Inspector", price: 179, text: "2,000 voice minutes per month" },
];

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      alternateName: "Inspectalk app",
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/#webpage`,
      url: `${SITE_URL}/`,
      name: SITE_TITLE,
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#app` },
      primaryImageOfPage: `${SITE_URL}/landing/workspace-desktop.png`,
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: "Inspectalk makes a voice-first property inspection app with Avery, an AI inspection assistant.",
      logo: { "@type": "ImageObject", "@id": `${SITE_URL}/#logo`, url: `${SITE_URL}/logo.png`, width: 512, height: 512, caption: SITE_NAME },
      image: { "@id": `${SITE_URL}/#logo` },
      sameAs: ["https://github.com/murphbuildsai/inspectalk"],
      parentOrganization: { "@id": `${SITE_URL}/#builtbymurph` },
    },
    { "@type": "Organization", "@id": `${SITE_URL}/#builtbymurph`, name: "BuiltByMurph" },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#app`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: SITE_DESCRIPTION,
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "Property inspection",
      operatingSystem: "Web",
      browserRequirements: "A modern web browser with a microphone, on a phone, tablet or computer",
      image: `${SITE_URL}/landing/workspace-desktop.png`,
      screenshot: [`${SITE_URL}/landing/workspace-desktop.png`, `${SITE_URL}/landing/workspace-phone.png`],
      featureList: [
        "Hands-free voice inspections with Avery, an AI inspection assistant",
        "Findings recorded against the right room and checklist item",
        "Up to three photos per finding",
        "Move-in and move-out inspection checklists",
        "Move-in vs move-out comparison that labels what changed since move-in",
        "Signature page on the PDF for landlord and tenant, or inspector and client",
        "Report details: inspection date, inspector name and license number, and the people involved",
        "Inspection report you review, approve and download as a PDF",
      ],
      audience: { "@type": "Audience", audienceType: "Property managers, landlords and home inspectors" },
      offers: PLANS.map((plan) => ({
        "@type": "Offer",
        name: plan.name,
        description: plan.text,
        price: String(plan.price),
        priceCurrency: "USD",
        url: `${SITE_URL}/pricing`,
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: String(plan.price),
          priceCurrency: "USD",
          unitCode: "MON",
          billingDuration: "P1M",
        },
      })),
      publisher: { "@id": `${SITE_URL}/#organization` },
      creator: { "@id": `${SITE_URL}/#builtbymurph` },
      award: "Third place, Napster API Ignite Hackathon 2026",
    },
    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,
      mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ],
};

export function Landing({ demoEnabled }: { demoEnabled: boolean }) {
  return (
    <div className="landing min-h-screen bg-[#081615] text-[#e8efec]" data-testid="landing">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }} />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded focus:bg-mint focus:px-3 focus:py-2 focus:text-forest">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#081615]/80 backdrop-blur-md">
        <nav className="mx-auto flex h-16 max-w-[1200px] items-center gap-3 px-5 sm:gap-6 sm:px-8" aria-label="Main">
          <a href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-7 w-7" />
            <span className="font-drafted text-[16px] font-bold text-white">Inspectalk</span>
          </a>
          <div className="ml-auto hidden items-center gap-7 text-sm text-[#9fb3ad] md:flex">
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#reports" className="hover:text-white">Reports</a>
            <a href="#avery" className="hover:text-white">Avery</a>
            <a href="#trust" className="hover:text-white">Guardrails</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
            <a href="/pricing" className="hover:text-white">Pricing</a>
          </div>
          <a href="/pricing" className="ml-auto inline-flex min-h-11 items-center text-sm text-[#9fb3ad] hover:text-white md:hidden">Pricing</a>
          <a
            href="/login"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-mint px-4 text-sm font-semibold text-forest transition-colors hover:bg-[#8fe6d0]"
          >
            Sign in
          </a>
        </nav>
      </header>

      <main id="main">
        {/* Hero: the headline, one action, then the product itself. */}
        <section className="relative overflow-hidden">
          <div aria-hidden="true" className="landing-grid pointer-events-none absolute inset-0" />
          <div className="relative mx-auto max-w-[1200px] px-5 pb-10 pt-16 sm:px-8 sm:pt-24">
            <h1 className="font-drafted max-w-[14ch] text-[44px] font-extrabold leading-[1.02] tracking-[-0.035em] text-white sm:text-[64px] lg:text-[80px]">
              Walk the room. Speak your findings.
            </h1>
            <p className="mt-6 max-w-[54ch] text-[17px] leading-relaxed text-[#a9bcb6] sm:text-lg">
              Inspectalk is a property inspection you do by talking. Avery, a live Napster agent, records each finding,
              ticks off the checklist and drafts the report while you keep your eyes on the walls.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
              <DemoButton demoEnabled={demoEnabled} />
              <a href="/login" className={SIGN_IN_BUTTON}>
                Sign in
              </a>
            </div>

            <div className="relative mt-16 pb-6 sm:mt-20">
              <figure className="landing-window hidden overflow-hidden rounded-2xl md:block border border-white/10 bg-[#0d201e] shadow-[0_40px_120px_-40px_rgb(0_0_0/0.8)]">
                <div className="flex h-9 items-center gap-2 border-b border-white/[0.07] px-4">
                  <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                  <span className="mx-auto rounded-md bg-white/[0.05] px-3 py-0.5 font-mono text-[11px] text-[#8aa19a]">inspectalk.app</span>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/landing/workspace-desktop.png"
                  width={1440}
                  height={1000}
                  alt="The Inspectalk workspace: Avery's video panel, the floor plan with open findings marked, and the kitchen checklist."
                  className="block w-full"
                  fetchPriority="high"
                />
              </figure>
              {/* Phones see the phone shot large; from tablets up it overlaps the desktop window. */}
              <figure className="relative mx-auto w-[74%] max-w-[300px] overflow-hidden rounded-[28px] border-[6px] border-[#1b302d] bg-[#0d201e] shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9)] md:absolute md:-bottom-8 md:right-8 md:mx-0 md:w-[30%] md:max-w-[230px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/landing/workspace-phone.png" width={780} height={1688} alt="The kitchen checklist on a phone, with large Satisfactory, Attention and Pending buttons." className="block w-full" />
              </figure>
            </div>
            <p className="mt-6 text-xs text-[#6f8780]">Westbrook Residence is a fictional demo property.</p>
          </div>
        </section>

        {/* How it works: a real sequence, so the three steps are in order. */}
        <section id="how" className="border-t border-white/[0.06]">
          <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8 sm:py-32">
            <h2 className="font-drafted max-w-[18ch] text-[34px] font-bold leading-[1.08] tracking-[-0.03em] text-white sm:text-5xl">
              From walkthrough to report, in one pass.
            </h2>
            <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-[#a9bcb6]">
              No clipboard, no matching photos to notes back at your desk, no typing it all up afterwards.
            </p>
            <ol className="mt-16 grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.07] md:grid-cols-3">
              {STEPS.map((s, i) => (
                <StepCard key={s.title} index={i} className="flex flex-col bg-[#081615] p-7 sm:p-8">
                  {s.art}
                  <h3 className="font-drafted mt-6 text-xl font-bold text-white">{s.title}</h3>
                  <p className="mt-2 flex-1 text-[15px] leading-relaxed text-[#a9bcb6]">{s.text}</p>
                  <p className="mt-6 border-t border-white/[0.07] pt-4 text-sm">
                    <span className="block text-[#6f8780]">{s.example.label}</span>
                    <span className="mt-1 flex items-center gap-2 text-[#e8efec]">
                      {s.example.accent === "dot" ? <span className="m-dot" aria-hidden="true" /> : null}
                      <span>
                        {s.example.value}
                        {s.example.accent === "caret" ? <span className="m-caret" aria-hidden="true" /> : null}
                      </span>
                    </span>
                  </p>
                </StepCard>
              ))}
            </ol>
          </div>
        </section>

        {/* Report features (D-083): the move-in comparison and the signature page. */}
        <section id="reports" className="border-t border-white/[0.06]">
          <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8 sm:py-32">
            <h2 className="font-drafted max-w-[20ch] text-[34px] font-bold leading-[1.08] tracking-[-0.03em] text-white sm:text-5xl">
              Ready for the move-out conversation.
            </h2>
            <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-[#a9bcb6]">
              Deposit questions come down to what the unit looked like at move-in. Inspectalk puts that record beside
              today&apos;s and gives everyone a page to sign.
            </p>
            <ul className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.07] md:grid-cols-2">
              {REPORT_FEATURES.map((f, i) => (
                <li key={f.title} className="flex flex-col bg-[#081615] p-7 sm:p-8" data-testid="report-feature">
                  <h3 className="font-drafted text-xl font-bold text-white">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#a9bcb6]">{f.text}</p>
                  {i === 0 ? (
                    <ul className="mb-6 mt-5 flex flex-wrap gap-2" aria-label="Change labels">
                      {COMPARISON_CHIPS.map((c) => (
                        <li key={c.label} className={`rounded-md px-2.5 py-1 text-[13px] font-semibold ${c.tone}`}>{c.label}</li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mb-6 mt-5 grid grid-cols-2 gap-3 text-[13px]" aria-hidden="true">
                      {["Landlord / manager", "Tenant(s)"].map((role) => (
                        <div key={role} className="rounded-md border border-white/[0.09] p-3">
                          <p className="font-semibold text-[#e8efec]">{role}</p>
                          <p className="mt-4 border-t border-white/25 pt-1 text-[#6f8780]">Signature</p>
                          <p className="mt-3 border-t border-white/25 pt-1 text-[#6f8780]">Date</p>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="mt-auto border-t border-white/[0.07] pt-4 text-sm leading-relaxed text-[#8aa19a]">{f.note}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* The API claim, shown with a real session. */}
        <section id="avery" className="border-t border-white/[0.06] bg-[#0b1c1a]">
          <div className="mx-auto grid max-w-[1200px] gap-14 px-5 py-24 sm:px-8 sm:py-32 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
            <div className="lg:sticky lg:top-28">
              <h2 className="font-drafted text-[34px] font-bold leading-[1.08] tracking-[-0.03em] text-white sm:text-5xl">
                A chatbot tells you what to click. Avery clicks it.
              </h2>
              <p className="mt-6 max-w-[48ch] text-[17px] leading-relaxed text-[#a9bcb6]">
                Avery acts through Napster Edge MCP tools that call the same engine as the buttons. Each tool checks its
                inputs and answers ok or not ok, and Avery only says something worked when it did.
              </p>
              <p className="mt-4 max-w-[48ch] text-[17px] leading-relaxed text-[#a9bcb6]">
                She can select rooms, record and correct findings, set checklist items, add rooms and items, caption
                photos and get the report ready. She can&apos;t approve anything.
              </p>
            </div>
            <figure className="rounded-2xl border border-white/10 bg-[#081615] p-5 sm:p-7">
              <figcaption className="mb-5 flex items-center justify-between gap-3 text-xs text-[#6f8780]">
                <span>From two live test sessions, November 27, trimmed</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-mint" aria-hidden="true" />
                  Quoted from Napster&apos;s transcript
                </span>
              </figcaption>
              <ol className="space-y-3">
                {SESSION.map((line, i) =>
                  "tool" in line ? (
                    <li key={i} className="ml-4 border-l border-mint/40 pl-4">
                      <p className="font-mono text-[12px] text-mint">{line.tool}</p>
                      <p className="mt-0.5 text-sm text-[#cfdcd7]">
                        <span className="mr-2 rounded bg-mint/15 px-1.5 py-0.5 text-[11px] font-semibold text-mint">ok</span>
                        {line.result}
                      </p>
                    </li>
                  ) : (
                    <li key={i} className="text-[15px] leading-relaxed">
                      <span className={`mr-2 text-xs font-semibold ${line.who === "Avery" ? "text-mint" : "text-[#8aa19a]"}`}>{line.who}</span>
                      <span className={line.who === "Avery" ? "text-white" : "text-[#cfdcd7]"}>{line.text}</span>
                    </li>
                  ),
                )}
              </ol>
            </figure>
          </div>
        </section>

        {/* Guardrails. */}
        <section id="trust" className="border-t border-white/[0.06]">
          <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8 sm:py-32">
            <h2 className="font-drafted max-w-[20ch] text-[34px] font-bold leading-[1.08] tracking-[-0.03em] text-white sm:text-5xl">
              Honest by design.
            </h2>
            <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-[#a9bcb6]">
              An inspection report can end up in a deposit dispute. So Avery records what you tell her and nothing more.
            </p>
            <dl className="mt-14 grid gap-x-12 gap-y-10 sm:grid-cols-2">
              {GUARDRAILS.map((g) => (
                <div key={g.title} className="border-t border-white/[0.09] pt-6">
                  <dt className="font-drafted text-lg font-bold text-white">{g.title}</dt>
                  <dd className="mt-2 max-w-[44ch] text-[15px] leading-relaxed text-[#a9bcb6]">{g.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Napster capabilities. */}
        <section className="border-t border-white/[0.06] bg-[#0b1c1a]">
          <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8 sm:py-28">
            <h2 className="font-drafted max-w-[22ch] text-[30px] font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-4xl">
              Built on Napster.
            </h2>
            <ul className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.07] sm:grid-cols-2 lg:grid-cols-3">
              {NAPSTER.map((n) => (
                <li key={n.name} className="bg-[#0b1c1a] p-6">
                  <p className="font-drafted font-bold text-white">{n.name}</p>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-[#a9bcb6]">{n.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Hackathon result (D-077): Napster's own Instagram post announcing the top three. */}
        <section id="award" className="border-t border-white/[0.06]">
          <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 py-24 sm:px-8 sm:py-28 lg:grid-cols-[minmax(0,1fr)_540px]">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-mint">Napster API Ignite Hackathon 2026</p>
              <h2 className="font-drafted mt-4 max-w-[20ch] text-[30px] font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-4xl">
                Third place, announced by Napster.
              </h2>
              <p className="mt-5 max-w-[48ch] text-[17px] leading-relaxed text-[#a9bcb6]">
                Inspectalk was built for Napster&apos;s API Ignite Hackathon by Billy Murphy of BuiltByMurph, and took third
                place. Napster shared the top three on Instagram.
              </p>
            </div>
            <InstagramEmbed permalink="https://www.instagram.com/p/Dgvp29xF4vt/" label="See Napster's post on Instagram" />
          </div>
        </section>

        {/* Questions and answers (D-069): visible text that matches the FAQPage JSON-LD. */}
        <section id="faq" className="border-t border-white/[0.06]">
          <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8 sm:py-28">
            <h2 className="font-drafted max-w-[22ch] text-[30px] font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-4xl">
              Questions, answered.
            </h2>
            <dl className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
              {FAQ.map((f) => (
                <div key={f.q} className="border-t border-white/[0.09] pt-6">
                  <dt className="font-drafted text-lg font-bold text-white">{f.q}</dt>
                  <dd className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-[#a9bcb6]">{f.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Closing action. */}
        <section className="border-t border-white/[0.06]">
          <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8 sm:py-32">
            <h2 className="font-drafted max-w-[16ch] text-[40px] font-extrabold leading-[1.04] tracking-[-0.035em] text-white sm:text-6xl">
              Try it on your next walkthrough.
            </h2>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
              <DemoButton demoEnabled={demoEnabled} />
              <a href="/login" className={SIGN_IN_BUTTON}>
                Sign in
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-8 gap-y-3 px-5 py-8 text-sm text-[#6f8780] sm:px-8">
          <span className="flex items-center gap-2 text-[#cfdcd7]">
            <BrandMark className="h-5 w-5" />
            Inspectalk
          </span>
          <span>Third place, Napster API Ignite Hackathon 2026 · Built by BuiltByMurph</span>
          <a href="/pricing" className="hover:text-white">Pricing</a>
          <a href="/privacy" className="hover:text-white">Privacy</a>
          <a href="/terms" className="hover:text-white">Terms</a>
        </div>
        {/* Use-case pages (D-084), linked so visitors and crawlers find them. */}
        <nav aria-label="Use cases" className="mx-auto flex max-w-[1200px] flex-wrap gap-x-8 gap-y-2 px-5 pb-8 text-sm text-[#6f8780] sm:px-8">
          {USE_CASES.map((u) => (
            <a key={u.slug} href={`/${u.slug}`} className="hover:text-white">{u.title}</a>
          ))}
        </nav>
      </footer>
    </div>
  );
}
