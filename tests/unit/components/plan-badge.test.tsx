// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PlanBadge } from "@/components/PlanBadge";

const now = Date.parse("2026-12-11T12:00:00Z");
const fetchMock = vi.fn();
function allowance(tier: string, days = 12) {
  return Response.json({ allowance: { tier, trialEndsAt: new Date(now + days * 86_400_000).toISOString() } });
}

beforeEach(() => {
  vi.spyOn(Date, "now").mockReturnValue(now);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("PlanBadge (D-074)", () => {
  it("shows trial days left and a See plans button in the top bar", async () => {
    fetchMock.mockResolvedValue(allowance("trial", 12));
    render(<PlanBadge isGuest={false} isDemo={false} />);
    const link = await screen.findByRole("link", { name: "See plans" });
    expect(link.getAttribute("href")).toBe("/pricing");
    expect(screen.getByText("Free trial · 12 days left")).toBeTruthy();
  });

  it("says 1 day, not 1 days", async () => {
    fetchMock.mockResolvedValue(allowance("trial", 1));
    render(<PlanBadge isGuest={false} isDemo={false} />);
    expect(await screen.findByText("Free trial · 1 day left")).toBeTruthy();
  });

  it("asks an expired member to choose a plan", async () => {
    fetchMock.mockResolvedValue(allowance("expired", 0));
    render(<PlanBadge isGuest={false} isDemo={false} />);
    expect((await screen.findByRole("link", { name: "Choose a plan" })).getAttribute("href")).toBe("/pricing");
    expect(screen.getByText("Trial ended")).toBeTruthy();
  });

  it.each([["solo", "Solo plan"], ["pro", "Pro plan"], ["inspector", "Inspector plan"]])("shows a quiet label for %s with no buy button", async (tier, label) => {
    fetchMock.mockResolvedValue(allowance(tier));
    render(<PlanBadge isGuest={false} isDemo={false} />);
    expect(await screen.findByText(label)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it.each([[{ isGuest: true, isDemo: false }], [{ isGuest: false, isDemo: true }]])("offers guests and the demo a free trial without calling the server: %j", (p) => {
    render(<PlanBadge {...p} />);
    expect(screen.getByRole("link", { name: "Start free trial" }).getAttribute("href")).toBe("/login");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows nothing if the plan can't be loaded", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 503 }));
    const { container } = render(<PlanBadge isGuest={false} isDemo={false} />);
    await Promise.resolve();
    expect(container.textContent).toBe("");
  });
});
