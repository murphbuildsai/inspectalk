// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import FaqPage, { metadata as faqMetadata } from "@/app/faq/page";
import ContactPage, { metadata as contactMetadata } from "@/app/contact/page";
import sitemap from "@/app/sitemap";
import { FAQ_ITEMS } from "@/lib/faq";
import { SITE_URL } from "@/lib/site";
import { FOOTER_LINKS, INFO_PAGE_PATHS, SUPPORT_EMAIL } from "@/lib/site-pages";

/** FAQ and Contact pages (D-088). The About page was dropped before launch. */
afterEach(cleanup);

function jsonLd(container: HTMLElement) {
  return JSON.parse(container.querySelector('script[type="application/ld+json"]')!.textContent!);
}

describe("FAQ page", () => {
  it("shows every question once, matching the FAQPage structured data", () => {
    const { container } = render(<FaqPage />);
    expect(faqMetadata.alternates?.canonical).toBe(`${SITE_URL}/faq`);
    const page = jsonLd(container)["@graph"].find((n: { "@type": string }) => n["@type"] === "FAQPage");
    expect(page.mainEntity).toHaveLength(FAQ_ITEMS.length);
    expect(new Set(FAQ_ITEMS.map((f) => f.q)).size).toBe(FAQ_ITEMS.length);
    for (const entry of page.mainEntity) {
      expect(screen.getByText(entry.name).tagName).toBe("DT");
      expect(screen.getByText(entry.acceptedAnswer.text).tagName).toBe("DD");
    }
    expect(screen.getByText(/3-minute voice session/).textContent).toContain("14-day free trial of Pro with 60 voice minutes");
  });

  it("moved off the homepage: no FAQ question or FAQPage left in the landing page", () => {
    const landing = readFileSync(join(process.cwd(), "src/components/landing/Landing.tsx"), "utf8");
    expect(landing).not.toContain('"FAQPage"');
    for (const f of FAQ_ITEMS) expect(landing).not.toContain(f.q);
    expect(landing).toContain('href="/faq"');
    expect(landing).not.toContain("Questions, answered.");
  });
});

describe("Contact page", () => {
  it("gives the support address and what to put in a bug report, with no reply-time promise", () => {
    const { container } = render(<ContactPage />);
    expect(contactMetadata.alternates?.canonical).toBe(`${SITE_URL}/contact`);
    expect(screen.getByTestId("contact-email").getAttribute("href")).toBe(`mailto:${SUPPORT_EMAIL}?subject=Inspectalk%20support`);
    expect(screen.getByText(/error message word for word/)).toBeTruthy();
    expect(container.textContent).not.toMatch(/within \d|business day|24 hours/i);
    const graph = jsonLd(container)["@graph"];
    expect(graph.some((n: { "@type": string }) => n["@type"] === "ContactPage")).toBe(true);
    expect(graph.find((n: { "@type": string }) => n["@type"] === "Organization").contactPoint.email).toBe(SUPPORT_EMAIL);
  });
});

describe("Contact form", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("shows the form, with the address under it, once email delivery is set up", () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_placeholder");
    vi.stubEnv("CONTACT_FROM_EMAIL", "Inspectalk <contact@inspectalk.app>");
    const { container } = render(<ContactPage />);
    const form = screen.getByTestId("contact-form");
    expect(form.querySelector('input[name="email"]')).toBeTruthy();
    expect(form.querySelector('textarea[name="message"]')).toBeTruthy();
    const trap = form.querySelector('input[name="website"]');
    expect(trap?.getAttribute("tabindex")).toBe("-1");
    expect(trap?.closest('[aria-hidden="true"]')).toBeTruthy();
    expect(screen.getByTestId("contact-email").getAttribute("href")).toBe(`mailto:${SUPPORT_EMAIL}?subject=Inspectalk%20support`);
    expect(container.textContent).not.toMatch(/within \d|business day|24 hours/i);
  });

  it("falls back to the email button when delivery isn't set up", () => {
    vi.stubEnv("RESEND_API_KEY", "");
    render(<ContactPage />);
    expect(screen.queryByTestId("contact-form")).toBeNull();
    expect(screen.getByText("Email support")).toBeTruthy();
  });
});

describe("Support address", () => {
  it("shows the inspectalk.app support address, never the old Gmail, on every page that gives an email", () => {
    for (const file of ["src/app/pricing/page.tsx", "src/app/privacy/page.tsx", "src/app/terms/page.tsx", "src/components/AccountMenu.tsx", "src/app/contact/page.tsx"]) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      expect(source, file).not.toMatch(/gmail\.com/i);
      expect(source, file).toContain("SUPPORT_EMAIL");
    }
    expect(SUPPORT_EMAIL).toBe("support@inspectalk.app");
  });
});

describe("Linked everywhere", () => {
  it("is in the sitemap and the shared footer links", () => {
    const urls = sitemap().map((e) => e.url);
    for (const path of INFO_PAGE_PATHS) {
      expect(urls).toContain(`${SITE_URL}${path}`);
      expect(FOOTER_LINKS.map((l) => l.href)).toContain(path);
    }
    expect(FOOTER_LINKS.map((l) => l.href)).not.toContain("/about");
  });
});
