import { expect, test, type Page } from "@playwright/test";

/** Phase 3 browser tests — LOCAL MODE (no Supabase, no Napster session, no credits). */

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

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("edge-mcp-tools")).toContainText("inspection_set_checklist_status");
});

test("all 11 approved tools are registered", async ({ page }) => {
  const names = await page.evaluate(async () => (await document.modelContext.getTools()).map((t) => t.name).sort());
  expect(names).toEqual([
    "inspection_add_checklist_item",
    "inspection_add_room",
    "inspection_caption_photo",
    "inspection_get_report_summary",
    "inspection_get_state",
    "inspection_mark_ready_for_review",
    "inspection_record_finding",
    "inspection_select_room",
    "inspection_set_checklist_status",
    "inspection_update_finding",
    "inspection_void_finding",
  ]);
});

test("floor plan click selects the room through the engine", async ({ page }) => {
  await page.getByTestId("plan-bathroom").click();
  await expect(page.getByTestId("room-bathroom")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("plan-bathroom")).toHaveAttribute("aria-pressed", "true");
});

test("Avery's checklist tool marks an item satisfactory and the UI + progress update", async ({ page }) => {
  await tool(page, "inspection_select_room", { roomId: "bathroom" });
  expect(await tool(page, "inspection_set_checklist_status", { checklistItemId: "toilet", status: "satisfactory" })).toMatchObject({ ok: true });
  await expect(page.getByTestId("checklist-toilet")).toHaveText("Satisfactory");
  await expect(page.getByTestId("progress-count")).toHaveText("1/16");
  await expect(page.getByTestId("plan-bathroom")).toHaveAttribute("aria-label", /1 of 4 items resolved/);
});

test("items with open findings can't be marked satisfactory", async ({ page }) => {
  await tool(page, "inspection_select_room", { roomId: "bathroom" });
  await tool(page, "inspection_record_finding", { description: "Fan rattles", severity: "minor", checklistItemId: "ventilation" });
  const res = await tool(page, "inspection_set_checklist_status", { checklistItemId: "ventilation", status: "satisfactory" });
  expect(res).toMatchObject({ ok: false, error: "ITEM_HAS_FINDINGS" });
  await expect(page.getByTestId("checklist-ventilation")).toHaveText("Needs attention");
});

test("manual edit + void: severity change, removal with reason, crossed out, item back to pending", async ({ page }) => {
  await page.getByTestId("room-kitchen").click();
  await page.getByTestId("finding-description").fill("Chipped countertop edge");
  await page.getByTestId("finding-severity").selectOption("minor");
  await page.locator("#finding-item").selectOption("countertops");
  await page.getByTestId("record-finding").click();
  const id = (await page.getByTestId("finding").first().innerText()).match(/fnd-\d{4}/)![0];

  await page.getByTestId(`severity-${id}`).selectOption("moderate");
  await expect(page.getByTestId("finding-feedback")).toContainText(`Updated ${id}`);

  await page.getByTestId(`void-${id}`).click();
  await page.getByTestId(`void-reason-${id}`).fill("Recorded in the wrong unit");
  await page.getByTestId(`void-confirm-${id}`).click();
  await expect(page.getByTestId("finding").first()).toHaveAttribute("data-status", "voided");
  await expect(page.getByTestId("finding").first()).toContainText("Recorded in the wrong unit");
  await expect(page.getByTestId("checklist-countertops")).toHaveText("Pending");
});

test("ready for review: refused while pending, then locks; only the inspector reopens", async ({ page }) => {
  const notReady = await tool(page, "inspection_mark_ready_for_review", { status: "ready_for_review" });
  expect(notReady).toMatchObject({ ok: false, error: "NOT_READY" });
  await expect(page.getByTestId("mark-ready")).toBeDisabled();

  // Resolve all 16 items through Avery's tool path.
  for (const [room, items] of [
    ["living-room", ["walls", "flooring", "windows", "outlets-lighting"]],
    ["kitchen", ["cabinets", "countertops", "appliances", "sink-faucet"]],
    ["bedroom", ["walls", "flooring", "closet", "windows"]],
    ["bathroom", ["toilet", "shower-tub", "vanity-sink", "ventilation"]],
  ] as const) {
    await tool(page, "inspection_select_room", { roomId: room });
    for (const item of items) await tool(page, "inspection_set_checklist_status", { checklistItemId: item, status: "satisfactory" });
  }
  await expect(page.getByTestId("progress-count")).toHaveText("16/16");

  expect(await tool(page, "inspection_mark_ready_for_review", { status: "ready_for_review" })).toMatchObject({ ok: true });
  await expect(page.getByTestId("locked-badge")).toBeVisible();
  expect(await tool(page, "inspection_record_finding", { description: "Late note", severity: "minor" })).toMatchObject({ ok: false, error: "INSPECTION_LOCKED" });

  await page.getByTestId("reopen").click();
  await expect(page.getByTestId("inspection-status")).toHaveText("In progress");
});
