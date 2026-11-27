import { expect, test, type Page } from "@playwright/test";

/** Phase 4 browser tests — LOCAL MODE (no Supabase, no Napster session, no credits). */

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

const ALL_ITEMS = [
  ["living-room", ["walls", "flooring", "windows", "outlets-lighting"]],
  ["kitchen", ["cabinets", "countertops", "appliances", "sink-faucet"]],
  ["bedroom", ["walls", "flooring", "closet", "windows"]],
  ["bathroom", ["toilet", "shower-tub", "vanity-sink", "ventilation"]],
] as const;

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("edge-mcp-tools")).toContainText("inspection_get_report_summary");
});

test("report view shows a data-only draft summary; Avery's summary tool returns the same lines", async ({ page }) => {
  await tool(page, "inspection_select_room", { roomId: "kitchen" });
  await tool(page, "inspection_record_finding", { description: "Faucet is leaking", severity: "moderate", checklistItemId: "sink-faucet" });
  await page.getByTestId("view-report").click();
  await expect(page.getByTestId("report-sheet")).toContainText("Move-out inspection report: Westbrook Residence");
  await expect(page.getByTestId("report-summary")).toContainText("The inspector reported 1 finding: 1 moderate.");
  await expect(page.getByTestId("report-sheet")).toContainText("Draft");

  const summary = await tool(page, "inspection_get_report_summary", {});
  expect(summary).toMatchObject({ ok: true, isDraft: true, approval: null });
  expect(summary.summary).toContain("The inspector reported 1 finding: 1 moderate.");
});

test("approval: not available until ready; human-only; stamps and locks", async ({ page }) => {
  await page.getByTestId("view-report").click();
  await expect(page.getByTestId("approval-panel")).toContainText("Mark the inspection ready for review first");

  for (const [room, items] of ALL_ITEMS) {
    await tool(page, "inspection_select_room", { roomId: room });
    for (const item of items) await tool(page, "inspection_set_checklist_status", { checklistItemId: item, status: "satisfactory" });
  }
  expect(await tool(page, "inspection_mark_ready_for_review", { status: "ready_for_review" })).toMatchObject({ ok: true });

  // There is no agent tool for approval at all.
  const names = await page.evaluate(async () => (await document.modelContext.getTools()).map((t) => t.name));
  expect(names.some((n) => /approve/i.test(n))).toBe(false);

  await expect(page.getByTestId("approve-report")).toBeDisabled();
  await page.getByTestId("approve-reviewed").check();
  await page.getByTestId("approver-name").fill("Jordan Lee");
  await page.getByTestId("approve-report").click();
  await expect(page.getByTestId("approval-stamp")).toContainText("Jordan Lee");
  await expect(page.getByTestId("inspection-status")).toHaveText("approved");

  // Approved = final: the Inspect view offers no actions the engine would reject.
  await page.getByTestId("view-inspect").click();
  await expect(page.getByTestId("approved-badge")).toContainText("Approved by Jordan Lee");
  await expect(page.getByTestId("mark-ready")).toHaveCount(0);
  await expect(page.getByTestId("room-kitchen")).toBeDisabled();
  await expect(page.getByTestId("locked-note")).toContainText("approved and final");

  expect(await tool(page, "inspection_record_finding", { description: "Late", severity: "minor" })).toMatchObject({ ok: false, error: "INSPECTION_LOCKED" });
});

test("Download PDF downloads a real PDF file (no print dialog); Print still prints", async ({ page }, testInfo) => {
  await expect(page.getByTestId("captions")).toContainText("Captions appear here once you start a session");
  await expect(page.getByTestId("floor-plan")).toBeVisible();
  await page.getByTestId("view-report").click();

  // Download PDF must not open the print dialog.
  await page.evaluate(() => {
    (window as unknown as { __printed: number }).__printed = 0;
    window.print = () => {
      (window as unknown as { __printed: number }).__printed += 1;
    };
  });
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-pdf").click()]);
  expect(download.suggestedFilename()).toMatch(/^westbrook-residence-move-out-report-v\d+\.pdf$/);
  const path = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(path);
  const { readFileSync } = await import("node:fs");
  const bytes = readFileSync(path);
  expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  expect(bytes.length).toBeGreaterThan(3000);
  expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(0);

  await page.getByTestId("print-report").click();
  expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
});
