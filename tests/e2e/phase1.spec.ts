import { expect, test } from "@playwright/test";

/**
 * Browser tests — run against `next dev` with SITESCRIBE_LIVE_SESSIONS_ENABLED=false
 * and no API key, so NO Napster session can be created. Agent tool calls are
 * exercised through the real document.modelContext surface the Web SDK uses.
 */

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("edge-mcp-tools")).toContainText("inspection_select_room");
});

test("shows heading, demo-mode banner and disabled live session", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "SiteScribe" })).toBeVisible();
  await expect(page.getByTestId("demo-banner")).toContainText("Demo mode");
  await expect(page.getByTestId("session-status")).toHaveText(/Not connected/);
  await expect(page.getByTestId("start-session")).toBeDisabled();
});

test("runs in local mode without Supabase (no account bar, local banner)", async ({ page }) => {
  await expect(page.getByTestId("demo-banner")).toContainText("Local mode");
  await expect(page.getByTestId("account-bar")).toHaveCount(0);
});

test("inspection API requires cloud mode", async ({ request }) => {
  const res = await request.get("/api/inspections", { headers: { "x-sitescribe-client": "sitescribe-web" } });
  expect(res.status()).toBe(503);
  expect((await res.json()).error).toBe("CLOUD_NOT_CONFIGURED");
});

test("page load and reload never request a session token", async ({ page }) => {
  const sessionRequests: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("/api/napster/session")) sessionRequests.push(req.method());
  });
  await page.reload();
  await expect(page.getByTestId("edge-mcp-tools")).toContainText("inspection_get_state");
  await page.waitForTimeout(1500);
  expect(sessionRequests).toEqual([]);
});

test("session endpoint rejects requests without the client header", async ({ request }) => {
  const res = await request.post("/api/napster/session");
  expect(res.status()).toBe(403);
  const body = await res.json();
  expect(body).toEqual({ error: "MISSING_CLIENT_HEADER", message: "Request rejected." });
});

test("session endpoint refuses when live sessions are disabled", async ({ request }) => {
  const res = await request.post("/api/napster/session", {
    headers: { "x-sitescribe-client": "sitescribe-web", origin: "http://localhost:3100" },
  });
  expect(res.status()).toBe(403);
  expect((await res.json()).error).toBe("LIVE_SESSIONS_DISABLED");
});

test("manual controls select a room and record a finding", async ({ page }) => {
  await page.getByTestId("room-kitchen").click();
  await expect(page.getByTestId("room-kitchen")).toHaveAttribute("aria-selected", "true");
  await page.getByTestId("finding-description").fill("Scratched cabinet door");
  await page.getByTestId("finding-severity").selectOption("minor");
  await page.getByTestId("record-finding").click();
  await expect(page.getByTestId("finding")).toHaveCount(1);
  await expect(page.getByTestId("findings-list")).toContainText("Scratched cabinet door");
  await expect(page.getByTestId("activity-log")).toContainText("Manual");
});

test("invalid manual input is rejected and not recorded", async ({ page }) => {
  await page.getByTestId("room-bathroom").click();
  await page.getByTestId("developer-checks").locator("summary").click();
  await page.getByTestId("send-invalid").click();
  await expect(page.getByTestId("manual-feedback")).toContainText("Rejected");
  await expect(page.getByTestId("finding")).toHaveCount(0);
});

test("agent tool calls (via document.modelContext) update the visible UI immediately", async ({ page }) => {
  const run = (name: string, args: unknown) =>
    page.evaluate(
      async ([n, a]) => {
        const tools = await document.modelContext.getTools();
        const tool = tools.find((t) => t.name === n)!;
        const raw = await document.modelContext.executeTool(tool, JSON.stringify(a));
        return JSON.parse(JSON.parse(raw!).content[0].text);
      },
      [name, args] as const,
    );

  expect(await run("inspection_select_room", { roomId: "kitchen" })).toMatchObject({ ok: true });
  await expect(page.getByTestId("room-kitchen")).toHaveAttribute("aria-selected", "true");

  expect(
    await run("inspection_record_finding", { description: "Scratched cabinet door", severity: "minor", checklistItemId: "cabinets" }),
  ).toMatchObject({ ok: true });
  await expect(page.getByTestId("findings-list")).toContainText("Scratched cabinet door");
  await expect(page.getByTestId("findings-list")).toContainText("Avery (tool call)");
  await expect(page.getByTestId("checklist-cabinets")).toHaveText("Needs attention");
  await expect(page.getByTestId("activity-log")).toContainText("Avery tool");

  // Repeated execution must not duplicate.
  await run("inspection_record_finding", { description: "Scratched cabinet door", severity: "minor", checklistItemId: "cabinets" });
  await expect(page.getByTestId("finding")).toHaveCount(1);
});

test("live resource reflects manual changes for the agent", async ({ page }) => {
  await page.getByTestId("room-bedroom").click();
  const value = await page.evaluate(() => document.modelContext.readResource("state://inspection"));
  expect(value).toMatchObject({ activeRoom: { id: "bedroom" } });
});
