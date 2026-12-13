// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import FaqPage, { metadata as faqMetadata } from "@/app/faq/page";
import AboutPage, { metadata as aboutMetadata } from "@/app/about/page";
import ContactPage, { metadata as contactMetadata } from "@/app/contact/page";
import sitemap from "@/app/sitemap";
import { FAQ_ITEMS } from "@/lib/faq";
import { SITE_URL } from "@/lib/site";
import { FOOTER_LINKS, INFO_PAGE_PATHS, SUPPORT_EMAIL } from "@/lib/site-pages";

/** FAQ, About and Contact pages (D-088). */
vi.mock("@/components/landing/InstagramEmbed", () => ({ InstagramEmbed: () => <a href="https://www.instagram.com/p/Dgvp29xF4vt/">Napster post</a> }));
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

describe("About page", () => {
  it("names the founder and the hackathon result, with AboutPage and Person data", () => {
    const { container } = render(<AboutPage />);
    expect(aboutMetadata.alternates?.canonical).toBe(`${SITE_URL}/about`);
    expect(container.textContent).toContain("Billy Murphy");
    expect(screen.getByRole("heading", { name: "Third place, announced by Napster." })).toBeTruthy();
    const graph = jsonLd(container)["@graph"];
    expect(graph.some((n: { "@type": string }) => n["@type"] === "AboutPage")).toBe(true);
    expect(graph.find((n: { "@type": string }) => n["@type"] === "Person").name).toBe("Billy Murphy");
  });
});

describe("Linked everywhere", () => {
  it("is in the sitemap and the shared footer links", () => {
    const urls = sitemap().map((e) => e.url);
    for (const path of INFO_PAGE_PATHS) {
      expect(urls).toContain(`${SITE_URL}${path}`);
      expect(FOOTER_LINKS.map((l) => l.href)).toContain(path);
    }
  });
});
