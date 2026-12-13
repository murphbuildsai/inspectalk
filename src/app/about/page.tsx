import { InfoPage, INFO_H2, INFO_INNER, INFO_SECTION, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/landing/InfoPage";
import { InstagramEmbed } from "@/components/landing/InstagramEmbed";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { FOUNDER_ID, infoPageGraph, metadataForInfoPage } from "@/lib/site-pages";

// About page (D-088): the founder, why Inspectalk exists and the hackathon result. The quote is from Billy's own
// hackathon write-up (docs/SUBMISSION.md); keep it word for word.
const TITLE = "About Inspectalk and its founder, Billy Murphy";
const DESCRIPTION =
  "Inspectalk is a voice-first property inspection app made by Billy Murphy of BuiltByMurph. Why it was built, how Avery is kept honest, and its third place at Napster's API Ignite Hackathon.";

export const metadata = metadataForInfoPage("/about", TITLE, DESCRIPTION);

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    ...infoPageGraph("/about", "AboutPage", "About Inspectalk", DESCRIPTION, { mainEntity: { "@id": `${SITE_URL}/#organization` } }),
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      founder: { "@id": FOUNDER_ID },
      parentOrganization: { "@id": `${SITE_URL}/#builtbymurph` },
    },
    { "@type": "Organization", "@id": `${SITE_URL}/#builtbymurph`, name: "BuiltByMurph", founder: { "@id": FOUNDER_ID } },
    {
      "@type": "Person",
      "@id": FOUNDER_ID,
      name: "Billy Murphy",
      jobTitle: "Founder",
      worksFor: { "@id": `${SITE_URL}/#builtbymurph` },
      url: `${SITE_URL}/about`,
    },
  ],
};

const PRINCIPLES = [
  { title: "Avery records what you say", text: "Every finding is recorded as reported by the inspector. Avery can't see the property and never says she did." },
  { title: "A person approves every report", text: "Avery has no way to approve a report. You review it, approve it and download the PDF." },
  { title: "Your photos stay private", text: "Photos are stored privately, with location data removed before upload. Inspectalk doesn't sell data or run ads." },
];

export default function AboutPage() {
  return (
    <InfoPage
      testId="about-page"
      crumb="About"
      eyebrow="About"
      title="About Inspectalk"
      jsonLd={JSON_LD}
      intro={
        <p>
          Inspectalk is a voice-first property inspection app made by Billy Murphy, founder of BuiltByMurph. You walk the unit
          and talk; Avery, an AI inspection assistant built on Napster, records each finding against the right room and
          checklist item, and you approve the report.
        </p>
      }
    >
      <section className={`${INFO_SECTION} bg-[#0b1c1a]`}>
        <div className={INFO_INNER}>
          <h2 className={INFO_H2}>Why Inspectalk exists</h2>
          <figure className="mt-10 max-w-[64ch]">
            <blockquote className="border-l-2 border-mint/50 pl-6 text-[19px] leading-relaxed text-[#e8efec]">
              <p>
                Move-in and move-out inspections are slow: a clipboard, a pile of photos, then more time typing it all into a
                report. I remember home inspectors walking through with me, juggling a clipboard and struggling to do it all by
                hand. I like working smarter, not harder, and that looked like hard work that didn&apos;t need to be.
              </p>
            </blockquote>
            <figcaption className="mt-4 pl-6 text-sm text-[#8aa19a]">Billy Murphy, founder of Inspectalk and BuiltByMurph</figcaption>
          </figure>
        </div>
      </section>

      <section className={INFO_SECTION}>
        <div className={`${INFO_INNER} grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_540px]`}>
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-mint">Napster API Ignite Hackathon 2026</p>
            <h2 className={`${INFO_H2} mt-4 max-w-[20ch]`}>Third place, announced by Napster.</h2>
            <p className="mt-5 max-w-[48ch] text-[17px] leading-relaxed text-[#a9bcb6]">
              Billy built Inspectalk for Napster&apos;s API Ignite Hackathon, and it took third place. Napster shared the top
              three on Instagram.
            </p>
          </div>
          <InstagramEmbed permalink="https://www.instagram.com/p/Dgvp29xF4vt/" label="See Napster's post on Instagram" />
        </div>
      </section>

      <section className={`${INFO_SECTION} bg-[#0b1c1a]`}>
        <div className={INFO_INNER}>
          <h2 className={INFO_H2}>How it&apos;s built</h2>
          <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-[#a9bcb6]">
            An inspection report can end up in a deposit dispute, so Inspectalk is built to keep the record honest.
          </p>
          <dl className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-3">
            {PRINCIPLES.map((p) => (
              <div key={p.title} className="border-t border-white/[0.09] pt-6">
                <dt className="font-drafted text-lg font-bold text-white">{p.title}</dt>
                <dd className="mt-2 text-[15px] leading-relaxed text-[#a9bcb6]">{p.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className={INFO_SECTION}>
        <div className={INFO_INNER}>
          <h2 className={INFO_H2}>Get in touch</h2>
          <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-[#a9bcb6]">Questions, feedback or a bug to report? Support email goes straight to Billy.</p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a href="/contact" className={PRIMARY_BUTTON}>Contact support</a>
            <a href="/" className={SECONDARY_BUTTON}>How Inspectalk works</a>
          </div>
        </div>
      </section>
    </InfoPage>
  );
}
