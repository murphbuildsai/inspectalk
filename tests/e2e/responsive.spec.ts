import { expect, test } from "@playwright/test";

/** Phone and tablet layout — LOCAL MODE (no Supabase, no Napster session, no credits). */

for (const [label, size] of [
  ["phone", { width: 375, height: 812 }],
  ["tablet", { width: 768, height: 1024 }],
] as const) {
  test(`${label}: no horizontal scroll; checklist and tabs are 44px touch targets`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/");
    await expect(page.getByTestId("edge-mcp-tools")).toContainText("inspection_select_room");
    await page.getByTestId("room-kitchen").click();

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);

    for (const id of ["set-cabinets-satisfactory", "set-cabinets-attention", "room-kitchen", "view-report", "record-finding"]) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box, id).not.toBeNull();
      expect(box!.height, `${id} height`).toBeGreaterThanOrEqual(44);
      expect(box!.width, `${id} width`).toBeGreaterThanOrEqual(44);
    }

    // Developer diagnostics are folded away by default.
    await expect(page.getByTestId("readiness")).toBeHidden();
    await expect(page.getByTestId("send-invalid")).toBeHidden();
  });
}
