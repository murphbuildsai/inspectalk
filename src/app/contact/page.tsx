import { InfoPage, INFO_H2, INFO_INNER, INFO_SECTION, PRIMARY_BUTTON } from "@/components/landing/InfoPage";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { ContactForm } from "@/components/landing/ContactForm";
import { contactFormEnabled } from "@/server/contact";
import { infoPageGraph, metadataForInfoPage, SUPPORT_CONTACT_POINT, SUPPORT_EMAIL } from "@/lib/site-pages";

// Contact and support page (D-088). No reply-time promise until the owner sets one.
const TITLE = "Contact Inspectalk support";
const DESCRIPTION = `Send a message or email ${SUPPORT_EMAIL} for help with Inspectalk, bug reports, billing questions and feedback, and see what to include in a bug report.`;

export const metadata = metadataForInfoPage("/contact", TITLE, DESCRIPTION);

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    ...infoPageGraph("/contact", "ContactPage", TITLE, DESCRIPTION, { mainEntity: { "@id": `${SITE_URL}/#organization` } }),
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      email: SUPPORT_EMAIL,
      contactPoint: SUPPORT_CONTACT_POINT,
    },
  ],
};

const BUG_REPORT = [
  "What you were doing, and what you expected to happen.",
  "What happened instead, with any error message word for word.",
  "The device and browser, for example an iPhone with Safari or a Windows laptop with Chrome.",
  "Roughly when it happened, and your time zone.",
  "A screenshot or screen recording, if you can.",
];

const OTHER_HELP = [
  { title: "Common questions", text: "The FAQ answers questions about the demo, the trial, photos, reports and signatures.", href: "/faq", link: "Read the FAQ" },
  { title: "Plans and billing", text: "Signed-in members can change or cancel their plan with Manage billing in the account menu.", href: "/pricing", link: "See pricing" },
  { title: "Your data", text: "The privacy page explains what Inspectalk stores, which services handle it and how to delete your account.", href: "/privacy", link: "Read the privacy page" },
];

export default function ContactPage() {
  // The form shows once email delivery is set up (D-091); until then, the plain email button.
  const showForm = contactFormEnabled();
  return (
    <InfoPage
      testId="contact-page"
      crumb="Contact"
      eyebrow="Support"
      title="Contact Inspectalk support"
      jsonLd={JSON_LD}
      intro={
        showForm ? (
          <p>
            Send a message with the form below for help with the app, bug reports, billing questions and feedback.
          </p>
        ) : (
          <>
            <p>
              Email <a href={`mailto:${SUPPORT_EMAIL}`} className="text-mint hover:underline">{SUPPORT_EMAIL}</a> for help with
              the app, bug reports, billing questions and feedback.
            </p>
            <div className="mt-9">
              <a href={`mailto:${SUPPORT_EMAIL}?subject=Inspectalk%20support`} className={PRIMARY_BUTTON} data-testid="contact-email">
                Email support
              </a>
            </div>
          </>
        )
      }
    >
      {showForm && (
        <section className={INFO_SECTION} id="message">
          <div className={INFO_INNER}>
            <h2 className={INFO_H2}>Send a message</h2>
            <div className="mt-10">
              <ContactForm email={SUPPORT_EMAIL} />
            </div>
            <p className="mt-8 max-w-[56ch] text-[15px] text-[#a9bcb6]">
              Prefer email? Write to{" "}
              <a href={`mailto:${SUPPORT_EMAIL}?subject=Inspectalk%20support`} className="text-mint hover:underline" data-testid="contact-email">
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </div>
        </section>
      )}

      <section className={`${INFO_SECTION} bg-[#0b1c1a]`}>
        <div className={INFO_INNER}>
          <h2 className={INFO_H2}>What to include in a bug report</h2>
          <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-[#a9bcb6]">The more of this you send, the faster a problem can be found and fixed.</p>
          <ol className="mt-10 max-w-[64ch] space-y-4 text-[15px] leading-relaxed text-[#cfdcd7]">
            {BUG_REPORT.map((line, i) => (
              <li key={line} className="flex gap-4 border-t border-white/[0.09] pt-4">
                <span className="font-drafted font-bold text-mint">{i + 1}</span>
                <span>{line}</span>
              </li>
            ))}
          </ol>
          <p className="mt-8 max-w-[64ch] text-sm text-[#8aa19a]">Please don&apos;t send passwords or card numbers. Inspectalk never needs them to help you.</p>
        </div>
      </section>

      <section className={INFO_SECTION}>
        <div className={INFO_INNER}>
          <h2 className={INFO_H2}>Other ways to get help</h2>
          <dl className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-3">
            {OTHER_HELP.map((h) => (
              <div key={h.title} className="border-t border-white/[0.09] pt-6">
                <dt className="font-drafted text-lg font-bold text-white">{h.title}</dt>
                <dd className="mt-2 text-[15px] leading-relaxed text-[#a9bcb6]">
                  {h.text} <a href={h.href} className="text-mint hover:underline">{h.link}</a>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </InfoPage>
  );
}
