// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountMenu } from "@/components/AccountMenu";
import { CLIENT_HEADER } from "@/napster/avery-session";
import { BUILT_IN_TEMPLATES } from "@/domain/templates";

vi.mock("@/lib/supabase/browser", () => ({ getSupabaseBrowserClient: () => null }));
const props = { email: "jordan@example.test", initialName: "Jordan", userId: "member-1", isDemo: false, sync: "off" as const };
const fetchMock = vi.fn();
/** Calls other than the plan lookup the menu makes when it opens. */
const actionCalls = () => fetchMock.mock.calls.filter(([url]) => url !== "/api/napster/allowance");

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(Response.json({ error: "PHOTO_CLEANUP_FAILED" }, { status: 502 }));
  vi.stubGlobal("fetch", fetchMock);
});

describe("AccountMenu templates", () => {
  it.each([{ isGuest: true }, { isDemo: true }, { userId: null }])("hides template actions for ineligible accounts: %j", (override) => {
    render(<AccountMenu {...props} {...override} />);
    fireEvent.click(screen.getByTestId("account-menu"));
    expect(screen.queryByRole("link", { name: "Templates" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save as template" })).toBeNull();
  });
  it("opens an inline form, validates a name, and copies the current inspection", async () => {
    // A fresh Response per call: the menu also loads the plan when it opens.
    fetchMock.mockImplementation(async () => Response.json({ template: { ...BUILT_IN_TEMPLATES[0], id: "saved", name: "My checklist", type: "custom" } }));
    render(<AccountMenu {...props} />);
    fireEvent.click(screen.getByTestId("account-menu"));
    expect(screen.getByRole("link", { name: "Templates" }).getAttribute("href")).toBe("/templates");
    fireEvent.click(screen.getByRole("button", { name: "Save as template" }));
    fireEvent.click(screen.getByRole("button", { name: "Save template" }));
    expect(actionCalls()).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("Template name"), { target: { value: " My checklist " } });
    fireEvent.click(screen.getByRole("button", { name: "Save template" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Saved My checklist"));
    expect(fetchMock).toHaveBeenCalledWith("/api/templates", {
      method: "POST", headers: { ...CLIENT_HEADER, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "My checklist", fromCurrentInspection: true }),
    });
  });
  it("shows the limit error and retains the name for retry", async () => {
    fetchMock.mockResolvedValue(Response.json({ error: "TEMPLATE_LIMIT" }, { status: 403 }));
    render(<AccountMenu {...props} />);
    fireEvent.click(screen.getByTestId("account-menu"));
    fireEvent.click(screen.getByRole("button", { name: "Save as template" }));
    fireEvent.change(screen.getByLabelText("Template name"), { target: { value: "My checklist" } });
    fireEvent.click(screen.getByRole("button", { name: "Save template" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("50 templates"));
    expect((screen.getByLabelText("Template name") as HTMLInputElement).value).toBe("My checklist");
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("AccountMenu deletion", () => {
  it.each([
    { isGuest: true }, { isDemo: true }, { userId: null },
  ])("hides deletion from ineligible accounts: %j", (override) => {
    render(<AccountMenu {...props} {...override} />);
    fireEvent.click(screen.getByTestId("account-menu"));
    expect(screen.queryByRole("button", { name: "Delete account" })).toBeNull();
  });

  it("requires exact DELETE, sends the guarded POST, and lets failures be retried", async () => {
    render(<AccountMenu {...props} />);
    fireEvent.click(screen.getByTestId("account-menu"));
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    const input = screen.getByLabelText("Type DELETE to confirm");
    const submit = screen.getByRole("button", { name: "Permanently delete account" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(input, { target: { value: "delete" } });
    expect(submit.disabled).toBe(true);
    fireEvent.change(input, { target: { value: "DELETE" } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/account/delete", {
      method: "POST", headers: { ...CLIENT_HEADER },
    }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/Some photos may already/));
    expect(submit.disabled).toBe(false);
  });

  it("cancels without sending a request and clears the typed confirmation", () => {
    render(<AccountMenu {...props} />);
    fireEvent.click(screen.getByTestId("account-menu"));
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm"), { target: { value: "DELETE" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(actionCalls()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    expect((screen.getByLabelText("Type DELETE to confirm") as HTMLInputElement).value).toBe("");
  });
});
