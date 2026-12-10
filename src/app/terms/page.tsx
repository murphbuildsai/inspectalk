// DRAFT — owner to have this reviewed before taking payments.
import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { SITE_URL } from "@/lib/site";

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
        <h2>Limits and future plans</h2>
        <p>Usage limits may apply, including limits on live sessions and photo uploads. Paid plans may be offered later with notice of their prices and terms before you choose to subscribe.</p>
      </section>
      <section>
        <h2>Limits on responsibility</h2>
        <p>To the extent allowed by applicable law, we are not responsible for losses caused by service interruptions, lost data, inaccurate reports, or decisions made using Inspectalk. Keep copies of reports you need and verify their contents. These terms do not remove rights or responsibilities that the law does not allow us to exclude.</p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>For questions about these terms, email <a href="mailto:murphbuildsai@gmail.com">murphbuildsai@gmail.com</a>. See our <a href="/privacy">Privacy page</a> for how the app handles data.</p>
      </section>
    </LegalPage>
  );
}
