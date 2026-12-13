import { SUPPORT_EMAIL } from "@/lib/site-pages";

/**
 * The Inspectalk FAQ (D-069, moved to /faq by D-088). Each answer stands on its own, so search and AI answer engines
 * can quote it without the rest of the page. Keep every claim true to the product; the same list feeds the FAQPage
 * JSON-LD on /faq. No question here may also appear on the homepage. Plan and billing questions live on /pricing.
 */
export type FaqSection = { id: string; title: string; items: { q: string; a: string }[] };

export const FAQ_SECTIONS: FaqSection[] = [
  {
    id: "basics",
    title: "The basics",
    items: [
      {
        q: "What is Inspectalk?",
        a: "Inspectalk (inspectalk.app) is a voice-first property inspection app. You walk each room and say what you see; Avery, an AI inspection assistant built on Napster, records each finding against the right room and checklist item and drafts a report that you review and approve.",
      },
      {
        q: "Who is Inspectalk for?",
        a: "Property managers, landlords and inspectors who do unit walkthroughs such as move-in and move-out inspections. The demo is a four-room apartment move-out inspection.",
      },
      {
        q: "What do I need to use Inspectalk?",
        a: "A phone, tablet or laptop with a modern web browser and a microphone. There is nothing to install. It works best on a phone or tablet while you walk the unit.",
      },
      {
        q: "Who built Inspectalk?",
        a: "Billy Murphy built Inspectalk through his agency, BuiltByMurph, for the Napster API Ignite Hackathon 2026, where it placed third.",
      },
    ],
  },
  {
    id: "inspecting",
    title: "Inspecting",
    items: [
      {
        q: "Which inspections can I do in Inspectalk?",
        a: "Inspectalk comes with four built-in templates: move-out inspection, move-in inspection, annual unit inspection and full home inspection. Members can also save their own templates, and you can add rooms and checklist items during any inspection.",
      },
      {
        q: "Does the AI make up findings?",
        a: "No. Every finding is recorded as reported by the inspector. Avery can't see the property and never claims she did, and she has no way to approve a report: approval is always done by a person.",
      },
      {
        q: "Can I add photos to findings?",
        a: "Yes. You can attach up to three photos to each finding. Photos are stored privately, location data is removed, and they appear in the report and the PDF.",
      },
    ],
  },
  {
    id: "reports",
    title: "Reports",
    items: [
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
    ],
  },
  {
    id: "trial",
    title: "Trying Inspectalk",
    items: [
      {
        q: "Is Inspectalk free to try?",
        a: "Yes. Choose Try the demo on inspectalk.app to get a private demo workspace without an email address, including one 3-minute voice session with Avery. Signing in with Google starts a 14-day free trial of Pro with 60 voice minutes. No card needed.",
      },
    ],
  },
  {
    id: "privacy-and-help",
    title: "Privacy and help",
    items: [
      {
        q: "Is my inspection data private?",
        a: "Yes. Photos are stored in a private bucket that only the inspection's owner can open, and location data is removed before upload. Inspectalk does not sell personal data and does not run ads. The privacy page lists the services that handle your data.",
      },
      {
        q: "How do I delete my account?",
        a: "Signed in, open the account menu, choose Delete account and type DELETE to confirm. This removes your account and its inspections, findings, checklists and photos, and it can't be undone.",
      },
      {
        q: "How do I get help or report a problem?",
        a: `Email ${SUPPORT_EMAIL}. For a bug, say what you were doing, what happened instead, which device and browser you used and roughly when it happened, and add a screenshot if you can.`,
      },
    ],
  },
];

export const FAQ_ITEMS = FAQ_SECTIONS.flatMap((s) => s.items);
