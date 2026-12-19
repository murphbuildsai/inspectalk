// DRAFT — owner to have this reviewed before taking payments.
import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { SITE_URL } from "@/lib/site";
import { SUPPORT_EMAIL } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Terms",
  description: "Plain-language terms for using Inspectalk's early-access property inspection app.",
  alternates: { canonical: `${SITE_URL}/terms` },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms">
      <section>
        <h2>Early access</h2>
        <p>By using Inspectalk, you agree to these terms. Inspectalk is an early-access app provided as is and as available. Features may change, and the app may contain errors or become unavailable. We do not promise uninterrupted service or error-free results.</p>
      </section>
      <section>
        <h2>The inspector is responsible</h2>
        <p>You are responsible for your findings, checking the accuracy and completeness of the inspection record, and reviewing and approving every report before relying on it or sharing it.</p>
        <p>Avery records what the inspector reports. She never claims to have inspected the property, invents findings, or approves reports. Approval is always human. Avery does not assign legal liability or certify safety or code compliance.</p>
      </section>
      <section>
        <h2>Acceptable use</h2>
        <p>Use Inspectalk only for lawful purposes and only submit information and photos you have permission to use. Do not upload harmful or unlawful material, harass others, attempt to access another person&apos;s records, bypass usage limits, or interfere with the service. We may suspend access for abuse.</p>
      </section>
      <section>
        <h2>Free trial and plans</h2>
        <p>Every new member gets a 14-day free trial of Pro with 60 voice minutes during the trial. No card is needed.</p>
        <p>Solo costs $19/month and includes 150 voice minutes per month. Pro costs $79/month and includes 600 voice minutes per month. Inspector costs $179/month and includes 2,000 voice minutes per month. On paid plans, a session can run until your minutes run out, up to 4 hours per session. Free trial sessions are up to 30 minutes. If the app stops responding (for example, your device turns off), the session ends within about two minutes and only the time used is counted. All plans include unlimited inspections, all templates including your own, report PDF, and manual (tap) inspecting.</p>
        <p>Plans are billed monthly. Cancel anytime in the billing portal; access continues to the end of the paid period. Voice minutes reset each billing period and don&apos;t roll over. Prices may change with notice.</p>
        <p>After the trial without a plan, your account becomes read-only. You can still sign in, view and download all past reports, and your templates stay. Starting new inspections and talking to Avery need a plan.</p>
        <p>Usage limits may apply, including limits on live sessions and photo uploads.</p>
      </section>
      <section>
        <h2>Limits on responsibility</h2>
        <p>To the extent allowed by applicable law, we are not responsible for losses caused by service interruptions, lost data, inaccurate reports, or decisions made using Inspectalk. Keep copies of reports you need and verify their contents. These terms do not remove rights or responsibilities that the law does not allow us to exclude.</p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>For questions about these terms, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. See our <a href="/privacy">Privacy page</a> for how the app handles data.</p>
      </section>
    </LegalPage>
  );
}
