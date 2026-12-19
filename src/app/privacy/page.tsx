// DRAFT — owner to have this reviewed before taking payments.
import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { SITE_URL } from "@/lib/site";
import { SUPPORT_EMAIL } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How Inspectalk handles account details, inspection records, photos and conversations with Avery.",
  alternates: { canonical: `${SITE_URL}/privacy` },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy">
      <section>
        <h2>Accounts and inspection records</h2>
        <p>Inspectalk uses Supabase Auth to sign you in with Google. Supabase stores your account details, including your email and name, along with your inspections, findings, checklists and photos. Trying the demo creates a guest workspace. When you continue with Google, Google shares your name, email address and profile picture with Inspectalk so we can create your account; we don&apos;t receive your Google password.</p>
      </section>
      <section>
        <h2>Your photos</h2>
        <p>Before a photo is uploaded, your browser re-encodes it and removes location and other EXIF metadata. Photos are stored in a private Supabase bucket and access is restricted to the inspection owner.</p>
        <p>Guest demo photos are deleted after 24 hours, with cleanup running when the demo workspace is next visited.</p>
      </section>
      <section>
        <h2>Conversations with Avery</h2>
        <p>Live voice and video sessions with Avery run through Napster. Audio and video are sent to Napster to run the conversation, and Napster keeps session transcripts. Avery records the inspection information you report.</p>
      </section>
      <section>
        <h2>Services we use</h2>
        <p>Inspectalk is hosted on Vercel. Supabase provides authentication and stores the app&apos;s records and photos. Napster provides the live conversation with Avery. Messages sent with the contact form are delivered by email through Resend.</p>
        <p>We do not sell your personal data. Inspectalk does not run ads.</p>
      </section>
      <section>
        <h2>Site analytics</h2>
        <p>We use Vercel Web Analytics to see how many people visit, which pages they open and which sites sent them. It does not set cookies. For each page view Vercel records the page address, the referring site, an approximate location (country, region and city), and the browser, operating system and device type. Vercel tells visits apart with a hash made from the request and discards it after 24 hours, and we only see totals, not individual visitors.</p>
      </section>
      <section>
        <h2>Payments</h2>
        <p>Payments are handled by Stripe. Inspectalk stores your Stripe customer id, plan, subscription status and billing period. Inspectalk never stores card numbers.</p>
      </section>
      <section>
        <h2>Deleting your account</h2>
        <p>Signed-in members can choose Delete account in the account menu and type DELETE to confirm. This removes your account and its inspections, findings, checklists and photos from Supabase. This action cannot be undone.</p>
        <p>In-app deletion does not delete session transcripts held by Napster. Contact us with questions about those records.</p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>For privacy questions, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
      </section>
    </LegalPage>
  );
}
