import { SITE_URL } from "@/lib/site";
import { SUPPORT_EMAIL } from "@/lib/site-pages";
import { MOVE_CHECKLIST_PDF, USE_CASES } from "@/lib/use-cases";

// llms.txt (D-069): a short plain-text summary for AI assistants and answer engines. Keep it true to the product.
export const dynamic = "force-static";

const BODY = `# Inspectalk

> Inspectalk (${SITE_URL.replace(/^https?:\/\//, "")}) is a voice-first property inspection web app. The inspector walks each room and speaks; Avery, an AI inspection assistant built on Napster, records findings against the right room and checklist item and drafts a report that the inspector reviews and approves.

## Key facts
- For property managers, landlords and inspectors doing unit walkthroughs such as move-in and move-out inspections.
- Runs in the browser on a phone, tablet or laptop with a microphone; nothing to install.
- Avery acts through 11 allowlisted, validated tools that call the same engine as the app's buttons.
- Findings are always recorded as reported by the inspector. Avery cannot see the property and cannot approve a report; approval is always done by a person.
- Up to three private photos per finding (location data removed); report review, approval, print and PDF download; full audit trail of changes.
- Move-in vs move-out comparison: on a move-out or annual inspection, link one of your move-in inspections and the report and PDF label each item New since move-in, Noted at move-in, Improved or No change. The move-in results are copied when linked.
- Every PDF has report details (inspection date, inspector name and license number, people involved) and a signature page: landlord/manager and tenant with an agree / do-not-agree box for rentals, inspector and client acknowledgement for home inspections. Signed by hand or with the user's own e-signature tool; Inspectalk does not collect e-signatures.
- Free demo with no account: one 3-minute voice session with Avery. Members get a 14-day free trial (60 voice minutes, no card); plans: Solo $19/month, Pro $79/month, Inspector $179/month.
- Built by Billy Murphy of BuiltByMurph. Third place, Napster API Ignite Hackathon 2026.

## Links
- [Home and demo](${SITE_URL}/)
- [Pricing](${SITE_URL}/pricing)
- [FAQ](${SITE_URL}/faq): the demo and trial, which inspections it does, photos, reports, signatures, privacy and help.
- [About](${SITE_URL}/about): who built Inspectalk (Billy Murphy, BuiltByMurph) and why.
- [Contact and support](${SITE_URL}/contact): ${SUPPORT_EMAIL} for help, bug reports, billing questions and feedback.

## Use cases
${USE_CASES.map((u) => `- [${u.title}](${SITE_URL}/${u.slug}): ${u.description}`).join("\n")}

## Free downloads
- [Move-in & move-out inspection checklist (PDF)](${SITE_URL}${MOVE_CHECKLIST_PDF.href}): a printable room-by-room checklist with move-in and move-out columns side by side, condition and photo boxes, notes and a signature page. Free, no email needed.
`;

export function GET() {
  return new Response(BODY, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
