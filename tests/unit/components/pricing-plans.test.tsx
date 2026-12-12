// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PricingPlans } from "@/components/PricingPlans";
import { CLIENT_HEADER } from "@/napster/avery-session";

const fetchMock = vi.fn();
const assign = vi.fn();
const realWindow = window;
const location = { search: "", assign };
function renderPlans() { render(<PricingPlans solo={<h2>Solo</h2>} pro={<h2>Pro</h2>} inspector={<h2>Inspector</h2>} />); }
function allowance(tier: string | null) { return Response.json({ allowance: tier ? { tier } : null }); }

beforeEach(() => {
  fetchMock.mockReset();
  assign.mockReset();
  location.search = "";
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("window", new Proxy(realWindow, { get: (target, key) => key === "location" ? location : Reflect.get(target, key) }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("PricingPlans", () => {
  it.each(["signed-out", "guest", "demo", null])("links %s visitors to the free trial sign-in", async (tier) => {
    fetchMock.mockResolvedValueOnce(tier === "signed-out" ? Response.json({}, { status: 401 }) : allowance(tier));
    renderPlans();
    const links = await screen.findAllByRole("link", { name: "Start free trial" });
    expect(links).toHaveLength(3);
    for (const link of links) expect(link.getAttribute("href")).toBe("/login");
    expect(fetchMock).toHaveBeenCalledWith("/api/napster/allowance", { cache: "no-store", headers: { ...CLIENT_HEADER } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each(["trial", "expired"].flatMap((tier) => ["solo", "pro", "inspector"].map((plan) => ({ tier, plan }))))("checks out a $tier member with the selected $plan plan and client header", async ({ tier, plan }) => {
    fetchMock.mockResolvedValueOnce(allowance(tier)).mockResolvedValueOnce(Response.json({ url: "https://checkout.stripe.com/test-pro" }));
    renderPlans();
    fireEvent.click(await screen.findByRole("button", { name: `Choose ${plan[0]!.toUpperCase()}${plan.slice(1)}` }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://checkout.stripe.com/test-pro"));
    expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/checkout", {
      method: "POST", headers: { ...CLIENT_HEADER, "Content-Type": "application/json" }, body: JSON.stringify({ plan }),
    });
  });

  it("checks out Solo and blocks repeat clicks while opening billing", async () => {
    let resolve!: (value: Response) => void;
    fetchMock.mockResolvedValueOnce(allowance("trial")).mockImplementationOnce(() => new Promise<Response>((done) => { resolve = done; }));
    renderPlans();
    fireEvent.click(await screen.findByRole("button", { name: "Choose Solo" }));
    fireEvent.click(screen.getByRole("button", { name: "Choose Pro" }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toEqual({ plan: "solo" });
    resolve(Response.json({ url: "https://checkout.stripe.com/test-solo" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://checkout.stripe.com/test-solo"));
  });

  it.each(["solo", "pro", "inspector"])("marks the current %s plan and opens the portal from the other plans", async (tier) => {
    fetchMock.mockResolvedValueOnce(allowance(tier)).mockResolvedValueOnce(Response.json({ url: "https://billing.stripe.com/test" }));
    renderPlans();
    const buttons = await screen.findAllByRole("button", { name: "Manage billing" });
    expect(buttons).toHaveLength(2);
    const current = screen.getByRole("article", { name: `${tier[0]!.toUpperCase()}${tier.slice(1)} plan` });
    expect(within(current).getByText("Your plan")).toBeTruthy();
    expect(within(current).queryByRole("button")).toBeNull();
    for (const button of buttons) {
      fetchMock.mockResolvedValue(Response.json({ url: "https://billing.stripe.com/test" }));
      fireEvent.click(button);
      await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    }
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://billing.stripe.com/test"));
    expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/portal", { method: "POST", headers: { ...CLIENT_HEADER } });
  });

  it.each(["trial", "pro"])("shows the configured-payments notice for %s and allows retry", async (tier) => {
    fetchMock.mockResolvedValueOnce(allowance(tier)).mockResolvedValueOnce(Response.json({ error: "BILLING_NOT_CONFIGURED" }, { status: 503 }));
    renderPlans();
    const [button] = await screen.findAllByRole("button", { name: tier === "trial" ? "Choose Pro" : "Manage billing" });
    fireEvent.click(button!);
    expect((await screen.findByRole("alert")).textContent).toBe("Payments aren't switched on yet. Check back soon.");
    expect((button as HTMLButtonElement).disabled).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it("uses the portal if checkout reports an existing subscription", async () => {
    fetchMock.mockResolvedValueOnce(allowance("trial"))
      .mockResolvedValueOnce(Response.json({ error: "ALREADY_SUBSCRIBED" }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ url: "https://billing.stripe.com/existing" }));
    renderPlans();
    fireEvent.click(await screen.findByRole("button", { name: "Choose Pro" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://billing.stripe.com/existing"));
    expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/portal", { method: "POST", headers: { ...CLIENT_HEADER } });
  });

  it("goes to checkout for the chosen plan when the saved billing account is missing", async () => {
    fetchMock.mockResolvedValueOnce(allowance("solo"))
      .mockResolvedValueOnce(Response.json({ error: "BILLING_ACCOUNT_MISSING" }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ url: "https://checkout.stripe.com/fresh" }));
    renderPlans();
    const [button] = await screen.findAllByRole("button", { name: "Manage billing" });
    fireEvent.click(button!);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://checkout.stripe.com/fresh"));
    expect(fetchMock.mock.calls[1]![0]).toBe("/api/billing/portal");
    expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/checkout", {
      method: "POST", headers: { ...CLIENT_HEADER, "Content-Type": "application/json" }, body: JSON.stringify({ plan: "pro" }),
    });
  });

  it("explains a missing billing account after a redirect from the account menu", async () => {
    location.search = "?billing=reselect";
    fetchMock.mockResolvedValueOnce(allowance("solo"));
    renderPlans();
    await screen.findAllByRole("button", { name: "Manage billing" });
    expect(screen.getByRole("status").textContent).toBe("We couldn't find your billing account. Choose a plan to set it up again.");
  });

  it("returns to sign-in when checkout requires a member account", async () => {
    fetchMock.mockResolvedValueOnce(allowance("trial")).mockResolvedValueOnce(Response.json({ error: "MEMBER_ACCOUNT_REQUIRED" }, { status: 403 }));
    renderPlans();
    fireEvent.click(await screen.findByRole("button", { name: "Choose Pro" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login"));
  });

  it("shows a calm cancellation notice without a billing request", async () => {
    location.search = "?billing=cancelled";
    fetchMock.mockResolvedValueOnce(allowance("trial"));
    renderPlans();
    await screen.findByRole("button", { name: "Choose Pro" });
    expect(screen.getByRole("status").textContent).toBe("Checkout cancelled — nothing was charged.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries a failed allowance lookup without offering the wrong billing action", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(allowance("pro"));
    renderPlans();
    await screen.findByRole("alert");
    expect(screen.queryByRole("link", { name: "Start free trial" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findAllByRole("button", { name: "Manage billing" })).toHaveLength(2);
  });

  it.each(["network", "missing-url"])("handles a %s billing failure without navigating", async (failure) => {
    fetchMock.mockResolvedValueOnce(allowance("trial"));
    if (failure === "network") fetchMock.mockRejectedValueOnce(new Error("offline"));
    else fetchMock.mockResolvedValueOnce(Response.json({}));
    renderPlans();
    fireEvent.click(await screen.findByRole("button", { name: "Choose Pro" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn't open billing. Please try again.");
    expect(assign).not.toHaveBeenCalled();
  });
});
