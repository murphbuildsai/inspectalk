import { InfoPage, INFO_H2, INFO_INNER, INFO_SECTION, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/landing/InfoPage";
import { FAQ_ITEMS, FAQ_SECTIONS } from "@/lib/faq";
import { infoPageGraph, metadataForInfoPage } from "@/lib/site-pages";

// FAQ page (D-088): the homepage FAQ moved here, grouped, plus help questions. Visible text matches the FAQPage JSON-LD.
const TITLE = "Inspectalk FAQ: trial, voice inspections, photos and reports";
const DESCRIPTION =
  "Answers about Inspectalk, the voice-first property inspection app: the free demo and trial, which inspections it does, photos, reports, signatures, privacy and getting help.";

export const metadata = metadataForInfoPage("/faq", TITLE, DESCRIPTION);

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": infoPageGraph("/faq", "FAQPage", "Inspectalk FAQ", DESCRIPTION, {
    mainEntity: FAQ_ITEMS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  }),
};

export default function FaqPage() {
  return (
    <InfoPage
      testId="faq-page"
      crumb="FAQ"
      eyebrow="Help"
      title="Inspectalk FAQ"
      jsonLd={JSON_LD}
      intro={
        <p>
          Short answers about trying Inspectalk, inspecting by voice, photos, reports and your data. Questions about plans,
          voice minutes and cancelling are on the <a href="/pricing" className="text-mint hover:underline">pricing page</a>.
        </p>
      }
    >
      {FAQ_SECTIONS.map((s, i) => (
        <section key={s.id} id={s.id} className={`${INFO_SECTION} ${i % 2 === 0 ? "bg-[#0b1c1a]" : ""}`}>
          <div className={INFO_INNER}>
            <h2 className={INFO_H2}>{s.title}</h2>
            <dl className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
              {s.items.map((f) => (
                <div key={f.q} className="border-t border-white/[0.09] pt-6" data-testid="faq-item">
                  <dt className="font-drafted text-lg font-bold text-white">{f.q}</dt>
                  <dd className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-[#a9bcb6]">{f.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      ))}

      <section className={INFO_SECTION}>
        <div className={INFO_INNER}>
          <h2 className={INFO_H2}>Still have a question?</h2>
          <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-[#a9bcb6]">Email support, or see what the plans include.</p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a href="/contact" className={PRIMARY_BUTTON}>Contact support</a>
            <a href="/pricing" className={SECONDARY_BUTTON}>See pricing</a>
          </div>
        </div>
      </section>
    </InfoPage>
  );
}
