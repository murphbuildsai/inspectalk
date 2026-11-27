import { expect, test, type Page } from "@playwright/test";

/** Rooms and items added during an inspection (D-052) — LOCAL MODE (no Supabase, no Napster session, no credits). */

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
  await expect(page.getByTestId("edge-mcp-tools")).toContainText("inspection_add_room");
});

test("Avery adds a room and an item; the UI, plan note and report show them", async ({ page }) => {
  expect(await tool(page, "inspection_add_room", { name: "Laundry room", items: ["Washer hookup", "Dryer vent"] })).toMatchObject({
    ok: true,
    result: { roomId: "laundry-room", activeRoom: "laundry-room" },
  });
  await expect(page.getByTestId("room-laundry-room")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("manual-controls")).toContainText("Laundry room checklist");
  await expect(page.getByTestId("checklist-dryer-vent")).toHaveText("Pending");
  await expect(page.getByTestId("plan-added-rooms")).toContainText("Laundry room");

  await tool(page, "inspection_select_room", { roomId: "bedroom" });
  expect(await tool(page, "inspection_add_checklist_item", { label: "Ceiling fan" })).toMatchObject({ ok: true, result: { itemId: "ceiling-fan" } });
  await expect(page.getByTestId("checklist-ceiling-fan")).toHaveText("Pending");
  expect(await tool(page, "inspection_add_checklist_item", { label: "Ceiling fan" })).toMatchObject({ ok: false, error: "ITEM_EXISTS" });

  await page.getByTestId("view-report").click();
  await expect(page.getByTestId("report-sheet")).toContainText("Laundry room");
  await expect(page.getByTestId("report-sheet")).toContainText("Added during inspection");
  await expect(page.getByTestId("report-sheet")).toContainText("Ceiling fan");
});

test("the inspector can add an item and a room by hand (same engine)", async ({ page }) => {
  await page.getByTestId("room-kitchen").click();
  await page.getByTestId("add-item-open").click();
  await page.locator("#add-item-label").fill("Range hood");
  await page.getByTestId("add-item-submit").click();
  await expect(page.getByTestId("checklist-range-hood")).toHaveText("Pending");
  await expect(page.getByTestId("manual-controls")).toContainText("added");

  await page.getByTestId("add-room-open").click();
  await page.locator("#add-room-name").fill("Balcony");
  await page.getByTestId("add-room-submit").click();
  await expect(page.getByTestId("room-balcony")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("checklist-general-condition")).toHaveText("Pending");
});

test("live case 6373f245: second bedroom added bare, then 'same items as the first bedroom' fills it (D-060)", async ({ page }) => {
  await tool(page, "inspection_add_room", { name: "Second bedroom" });
  await expect(page.getByTestId("checklist-general-condition")).toHaveText("Pending");
  expect(await tool(page, "inspection_add_checklist_item", { copyItemsFrom: "bedroom" })).toMatchObject({
    ok: true,
    result: { roomId: "second-bedroom", replacedPlaceholder: true, added: [{ label: "Walls & paint" }, {}, {}, { label: "Windows & blinds" }] },
  });
  await expect(page.getByTestId("checklist-general-condition")).toHaveCount(0);
  await expect(page.getByTestId("checklist-closet-doors")).toHaveText("Pending");

  expect(await tool(page, "inspection_add_room", { name: "Third bedroom", copyItemsFrom: "bedroom" })).toMatchObject({
    ok: true,
    result: { roomId: "third-bedroom", items: [{ id: "walls-paint" }, { id: "flooring" }, { id: "closet-doors" }, { id: "windows-blinds" }] },
  });
});
