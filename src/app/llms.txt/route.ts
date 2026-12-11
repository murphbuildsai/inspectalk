import { SITE_URL } from "@/lib/site";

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
- Free demo with no account: one 3-minute voice session with Avery. Members get a 14-day free trial (60 voice minutes, no card); plans: Solo $19/month, Pro $79/month, Inspector $179/month.
- Built by BuiltByMurph. Third place, Napster API Ignite Hackathon 2026.

## Links
- [Home and demo](${SITE_URL}/)
- [Pricing](${SITE_URL}/pricing)
`;

export function GET() {
  return new Response(BODY, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
