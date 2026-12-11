// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountMenu } from "@/components/AccountMenu";
import { CLIENT_HEADER } from "@/napster/avery-session";
import { BUILT_IN_TEMPLATES } from "@/domain/templates";

vi.mock("@/lib/supabase/browser", () => ({ getSupabaseBrowserClient: () => null }));
const props = { email: "jordan@example.test", initialName: "Jordan", userId: "member-1", isDemo: false, sync: "off" as const };
const fetchMock = vi.fn();
const assign = vi.fn();
const realWindow = window;
const now = Date.parse("2026-12-11T12:00:00Z");
function openMenu() { fireEvent.click(screen.getByTestId("account-menu")); }
function allowance(tier: string, days = 9) { return Response.json({ allowance: { tier, trialEndsAt: new Date(now + days * 86_400_000).toISOString() } }); }

beforeEach(() => {
  vi.spyOn(Date, "now").mockReturnValue(now);
  fetchMock.mockReset();
  assign.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("window", new Proxy(realWindow, { get: (target, key) => key === "location" ? { assign } : Reflect.get(target, key) }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("AccountMenu plan section", () => {
  it("loads only on open, shows days left, and refreshes when reopened", async () => {
    fetchMock.mockResolvedValueOnce(allowance("trial")).mockResolvedValueOnce(allowance("expired"));
    render(<AccountMenu {...props} />);
    expect(fetchMock).not.toHaveBeenCalled();
    openMenu();
    expect(await screen.findByText("Free trial · 9 days left")).toBeTruthy();
    expect(screen.getByRole("link", { name: "See plans" }).getAttribute("href")).toBe("/pricing");
    expect(fetchMock).toHaveBeenCalledWith("/api/napster/allowance", { cache: "no-store", headers: { ...CLIENT_HEADER } });
    openMenu();
    openMenu();
    expect(await screen.findByText("Trial ended")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("uses singular day for the last trial day", async () => {
    fetchMock.mockResolvedValueOnce(allowance("trial", 1));
    render(<AccountMenu {...props} />);
    openMenu();
    expect(await screen.findByText("Free trial · 1 day left")).toBeTruthy();
  });

  it.each(["solo", "pro", "inspector"])("shows the %s label and posts to the billing portal", async (tier) => {
    fetchMock.mockResolvedValueOnce(allowance(tier)).mockResolvedValueOnce(Response.json({ url: "https://billing.stripe.com/test" }));
    render(<AccountMenu {...props} />);
    openMenu();
    expect(await screen.findByText(`${tier[0]!.toUpperCase()}${tier.slice(1)} plan`)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Manage billing" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://billing.stripe.com/test"));
    expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/portal", { method: "POST", headers: { ...CLIENT_HEADER } });
  });

  it.each([{ isDemo: true }, { isGuest: true }, { userId: null }])("hides plans and skips lookup for %j", (override) => {
    render(<AccountMenu {...props} {...override} />);
    openMenu();
    expect(screen.queryByRole("region", { name: "Plan" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("can retry an allowance failure while preserving the other controls", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(allowance("trial"));
    render(<AccountMenu {...props} />);
    openMenu();
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load your plan.");
    expect(screen.getByLabelText("Your name")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Free trial · 9 days left")).toBeTruthy();
  });

  it("shows the payments notice on portal failure", async () => {
    fetchMock.mockResolvedValueOnce(allowance("pro")).mockResolvedValueOnce(Response.json({ error: "BILLING_NOT_CONFIGURED" }, { status: 503 }));
    render(<AccountMenu {...props} />);
    openMenu();
    fireEvent.click(await screen.findByRole("button", { name: "Manage billing" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Payments aren't switched on yet. Check back soon.");
    expect(assign).not.toHaveBeenCalled();
  });

  it("keeps template validation and saving intact alongside the allowance lookup", async () => {
    fetchMock.mockImplementation(async (url: string) => url === "/api/napster/allowance"
      ? allowance("trial")
      : Response.json({ template: { ...BUILT_IN_TEMPLATES[0], id: "saved", name: "My checklist", type: "custom" } }));
    render(<AccountMenu {...props} />);
    openMenu();
    await screen.findByText("Free trial · 9 days left");
    fireEvent.click(screen.getByRole("button", { name: "Save as template" }));
    fireEvent.click(screen.getByRole("button", { name: "Save template" }));
    expect(fetchMock.mock.calls.filter(([, options]) => options.method === "POST")).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("Template name"), { target: { value: "My checklist" } });
    fireEvent.click(screen.getByRole("button", { name: "Save template" }));
    expect((await screen.findByRole("status")).textContent).toContain("Saved My checklist");
    expect(fetchMock).toHaveBeenLastCalledWith("/api/templates", {
      method: "POST", headers: { ...CLIENT_HEADER, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "My checklist", fromCurrentInspection: true }),
    });
  });

  it("cancels deletion without a mutation request and clears its confirmation", async () => {
    fetchMock.mockResolvedValueOnce(allowance("trial"));
    render(<AccountMenu {...props} />);
    openMenu();
    await screen.findByText("Free trial · 9 days left");
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm"), { target: { value: "DELETE" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(fetchMock.mock.calls.filter(([, options]) => options.method === "POST")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    expect((screen.getByLabelText("Type DELETE to confirm") as HTMLInputElement).value).toBe("");
  });
});
