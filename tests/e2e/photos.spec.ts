import { expect, test, type Page } from "@playwright/test";

/** Photo evidence (D-058) — LOCAL MODE (photos stay in the tab; no Supabase, no Napster session, no credits). */

async function tool(page: Page, name: string, args: unknown) {
  return page.evaluate(
    async ([n, a]) => {
      const tools = await document.modelContext.getTools();
      const t = tools.find((x) => x.name === n)!;
      return JSON.parse(JSON.parse((await document.modelContext.executeTool(t, JSON.stringify(a)))!).content[0].text);
    },
    [name, args] as const,
  );
}

/** A large "camera" photo made in the browser, so resizing is exercised. */
async function bigPhoto(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 3000;
    c.height = 2000;
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 3000, 2000);
    grad.addColorStop(0, "#c8372d");
    grad.addColorStop(1, "#244a6e");
    g.fillStyle = grad;
    g.fillRect(0, 0, 3000, 2000);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  });
  return Buffer.from(b64, "base64");
}

test("add a photo to a finding: resized, thumbnail, Avery captions it, report and PDF include it", async ({ page }, testInfo) => {
  await page.goto("/");
  await expect(page.getByTestId("edge-mcp-tools")).toContainText("inspection_caption_photo");
  await tool(page, "inspection_select_room", { roomId: "kitchen" });
  const rec = await tool(page, "inspection_record_finding", { description: "Water stain under the sink", severity: "minor", checklistItemId: "sink-faucet" });
  const findingId = rec.result.findingId as string;

  // Avery can't caption before there is a photo.
  expect(await tool(page, "inspection_caption_photo", { findingId, caption: "Too early" })).toMatchObject({ ok: false, error: "UNKNOWN_PHOTO" });

  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId(`add-photo-${findingId}`).click()]);
  await chooser.setFiles({ name: "IMG_0001.png", mimeType: "image/png", buffer: await bigPhoto(page) });

  const thumb = page.getByTestId(`photos-${findingId}`).locator("img").first();
  await expect(thumb).toBeVisible();
  expect(await thumb.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1600, 1067]);
  await expect(page.getByTestId(`photos-${findingId}`)).toContainText("Water stain under the sink");

  const cap = await tool(page, "inspection_caption_photo", { findingId, caption: "Close-up of the stain" });
  expect(cap).toMatchObject({ ok: true, result: { changed: true } });
  await expect(page.getByTestId(`photos-${findingId}`)).toContainText("Close-up of the stain");

  // Report shows the photo; the PDF embeds it.
  await page.getByTestId("view-report").click();
  await expect(page.getByTestId("report-photos").locator("img")).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-pdf").click()]);
  const path = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(path);
  const { readFileSync } = await import("node:fs");
  const pdf = readFileSync(path).toString("latin1");
  expect(pdf.startsWith("%PDF-")).toBe(true);
  expect(pdf).toMatch(/\/Subtype\s*\/Image/);

  // Remove it again (inspector only).
  await page.getByTestId("view-inspect").click();
  const photoId = (await tool(page, "inspection_get_state", {})).state.findings[0].photos[0].id as string;
  await page.getByTestId(`remove-photo-${photoId}`).click();
  await expect(page.getByTestId(`photos-${findingId}`).locator("img")).toHaveCount(0);
});

test("non-image files are refused and nothing is recorded", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("edge-mcp-tools")).toContainText("inspection_caption_photo");
  await tool(page, "inspection_select_room", { roomId: "bathroom" });
  const rec = await tool(page, "inspection_record_finding", { description: "Cracked tile", severity: "minor" });
  const findingId = rec.result.findingId as string;
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId(`add-photo-${findingId}`).click()]);
  await chooser.setFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a photo") });
  await expect(page.getByTestId("finding-feedback")).toContainText("isn't an image");
  expect((await tool(page, "inspection_get_state", {})).state.findings[0].photos).toBeUndefined();
});
