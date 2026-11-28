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
  for (const id of ["how", "avery", "trust"]) await expect(page.locator(`#${id}`)).toHaveCount(1);
  for (const img of await page.locator("img").all()) {
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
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
