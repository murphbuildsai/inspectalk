import { expect, test } from "@playwright/test";

/** Public landing page (D-066), at /welcome (in local mode "/" is the workbench). No sign-in, no session, no credits. */

test("landing: headline, one action, real product shots, honest session label, working anchors", async ({ page }) => {
  await page.goto("/welcome");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Walk the room. Speak your findings.");
  // One primary action: "Try the demo" when the demo is on, otherwise a link into the app. Never clicked here.
  await expect(page.getByTestId("landing-demo").or(page.getByRole("link", { name: "Open Inspectalk" })).first()).toBeVisible();
  for (const link of await page.getByRole("link", { name: "Sign in", exact: true }).all()) await expect(link).toHaveAttribute("href", "/login");
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(3);
  await expect(page.getByText("From two live test sessions, November 27, trimmed")).toBeVisible();
  for (const id of ["how", "reports", "avery", "trust"]) await expect(page.locator(`#${id}`)).toHaveCount(1);
  // Report features (D-083): the move-in comparison and the signature page.
  await expect(page.getByTestId("report-feature")).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "Move-in vs move-out comparison" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A signature page in every PDF" })).toBeVisible();
  for (const img of await page.locator("img").all()) {
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
});

test("landing: how-it-works cards play once when scrolled in, and never arm under reduced motion (D-067)", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto("/welcome");
  const cards = page.locator(".step-card");
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toHaveAttribute("data-motion", "armed");
  await page.locator("#how ol").scrollIntoViewIfNeeded();
  for (const card of await cards.all()) await expect(card).toHaveAttribute("data-motion", /play|done/);
  for (const card of await cards.all()) await expect(card).toHaveAttribute("data-motion", "done", { timeout: 5000 });
  await ctx.close();

  const still = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const calm = await still.newPage();
  await calm.goto("/welcome");
  await calm.locator("#how ol").scrollIntoViewIfNeeded();
  await calm.locator(".step-card").nth(1).hover();
  for (const card of await calm.locator(".step-card").all()) await expect(card).not.toHaveAttribute("data-motion", /.+/);
  expect(await calm.evaluate(() => document.getAnimations().length)).toBe(0);
  await still.close();
});

test("landing on a phone: no sideways scroll, the phone shot is shown, the desktop window is not", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto("/welcome");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByAltText(/kitchen checklist on a phone/)).toBeVisible();
  await expect(page.getByAltText(/The Inspectalk workspace/)).toBeHidden();
  await ctx.close();
});

test("use-case pages (D-084, D-085): phrase-first heading, examples, checklist, and links to each other", async ({ page }) => {
  for (const [path, heading] of [
    ["/move-out-inspection-checklist", "Move-out inspection checklist, room by room, by voice."],
    ["/move-in-inspection-checklist", "Move-in inspection checklist that sets up the move-out."],
    ["/property-inspection-app", "Property inspection app for every rental walkthrough."],
    ["/home-inspection-app", "Home inspection app you run by voice, roof to garage."],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.getByTestId("use-case-example")).toHaveCount(3);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${path}$`));
    await expect(page.getByRole("navigation", { name: "Other uses" }).getByRole("link")).toHaveCount(3);
  }
  await page.goto("/welcome");
  await expect(page.getByRole("navigation", { name: "Use cases" }).getByRole("link")).toHaveCount(4);
});

test("move-out checklist page offers the printable checklist PDF (D-086)", async ({ page, request }) => {
  await page.goto("/move-out-inspection-checklist");
  const href = "/downloads/move-in-move-out-inspection-checklist.pdf";
  await expect(page.getByTestId("checklist-download")).toHaveAttribute("href", href);
  await expect(page.getByTestId("checklist-download-hero")).toHaveAttribute("href", href);
  const res = await request.get(href);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/pdf");
});

test("FAQ, About and Contact pages (D-088): public, own canonical, linked from the footer; homepage FAQ moved", async ({ page }) => {
  for (const [path, heading] of [
    ["/faq", "Inspectalk FAQ"],
    ["/about", "About Inspectalk"],
    ["/contact", "Contact Inspectalk support"],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${path}$`));
  }
  await page.goto("/welcome");
  for (const path of ["/faq", "/about", "/contact"]) await expect(page.locator(`footer a[href="${path}"]`)).toHaveCount(1);
  const graphs = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(graphs.join("")).not.toContain("FAQPage");
  await expect(page.getByRole("link", { name: "Read the FAQ" })).toHaveAttribute("href", "/faq");
});
