// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountMenu } from "@/components/AccountMenu";
import { CLIENT_HEADER } from "@/napster/avery-session";

vi.mock("@/lib/supabase/browser", () => ({ getSupabaseBrowserClient: () => null }));
const props = { email: "jordan@example.test", initialName: "Jordan", userId: "member-1", isDemo: false, sync: "off" as const };
const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(Response.json({ error: "PHOTO_CLEANUP_FAILED" }, { status: 502 }));
  vi.stubGlobal("fetch", fetchMock);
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
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    expect((screen.getByLabelText("Type DELETE to confirm") as HTMLInputElement).value).toBe("");
  });
});
