// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import PricingPage, { metadata } from "@/app/pricing/page";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";
import { SITE_URL } from "@/lib/site";

vi.mock("@/components/PricingPlans", () => ({
  PricingPlans: ({ solo, pro, inspector }: Record<"solo" | "pro" | "inspector", ReactNode>) => <div><article aria-label="Solo">{solo}</article><article aria-label="Pro">{pro}</article><article aria-label="Inspector">{inspector}</article></div>,
}));
afterEach(cleanup);

describe("Pricing page and legal copy", () => {
  it("renders the exact plan facts and team contact with a pricing canonical", () => {
    render(<PricingPage />);
    expect(metadata.alternates?.canonical).toBe(`${SITE_URL}/pricing`);
    expect(metadata.title).toBe("Pricing");
    for (const [name, price, minutes, sessionLimit, tagline] of [["Solo", "$19", "150", "4 hours", "For landlords."], ["Pro", "$79", "600", "4 hours", "For property managers."], ["Inspector", "$179", "2,000", "4 hours", "For home inspectors."]] as const) {
      const card = within(screen.getByRole("article", { name }));
      expect(card.getByText(price)).toBeTruthy();
      expect(card.getByText(`${minutes} voice minutes per month`)).toBeTruthy();
      for (const feature of [`Use your minutes however you like, in sessions up to ${sessionLimit}`, tagline, "Unlimited inspections", "All templates, including your own", "Report PDF", "Manual (tap) inspecting included"]) expect(card.getByText(feature)).toBeTruthy();
    }
    expect(metadata.description).toContain("Solo is $19/month; Pro is $79/month; Inspector is $179/month");
    expect(screen.getByText(/Solo is \$19\/month, Pro is \$79\/month, and Inspector is \$179\/month/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Contact us" }).getAttribute("href")).toBe("mailto:murphbuildsai@gmail.com?subject=Inspectalk%20for%20teams");
  });

  it("renders seven visible FAQs matching the FAQPage structured data", () => {
    const { container } = render(<PricingPage />);
    const json = JSON.parse(container.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(json["@type"]).toBe("FAQPage");
    expect(json.mainEntity).toHaveLength(7);
    expect(screen.getByText("Which plan is right for me?")).toBeTruthy();
    expect(screen.getByText(/roughly 8-13 apartment move-outs/).textContent).toContain("about 13 full home inspections");
    expect(screen.getByText("How long can a voice session last?")).toBeTruthy();
    expect(screen.getByText(/up to 4 hours per session/).textContent).toContain("Free trial sessions last up to 30 minutes");
    expect(container.textContent).not.toContain("goes quiet");
    for (const entry of json.mainEntity) {
      expect(screen.getByText(entry.name).tagName).toBe("DT");
      expect(screen.getByText(entry.acceptedAnswer.text).tagName).toBe("DD");
    }
  });

  it("shows the new privacy date and Stripe storage disclosure", () => {
    const { container } = render(<PrivacyPage />);
    expect(screen.getByText("Last updated: December 11, 2026")).toBeTruthy();
    expect(container.textContent).not.toContain("December 10, 2026");
    expect(container.textContent).toContain("Stripe customer id, plan, subscription status and billing period");
    expect(container.textContent).toContain("never stores card numbers");
  });

  it("replaces future-plans terms with the trial and monthly billing terms", () => {
    const { container } = render(<TermsPage />);
    expect(screen.getByText("Last updated: December 11, 2026")).toBeTruthy();
    for (const fact of ["14-day free trial of Pro with 60 voice minutes", "Solo costs $19/month", "Pro costs $79/month", "Inspector costs $179/month and includes 2,000 voice minutes per month", "up to 4 hours per session", "Free trial sessions are up to 30 minutes", "only the time used is counted", "Plans are billed monthly", "Cancel anytime in the billing portal", "access continues to the end of the paid period", "don't roll over", "Prices may change with notice", "read-only", "your templates stay"]) expect(container.textContent).toContain(fact);
    expect(container.textContent).not.toContain("Paid plans may be offered later");
    expect(container.textContent).not.toContain("December 10, 2026");
  });
});
