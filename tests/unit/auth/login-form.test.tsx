// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LoginForm } from "@/components/LoginForm";

const { auth, getClient } = vi.hoisted(() => ({
  auth: { signInWithOAuth: vi.fn(), signInWithOtp: vi.fn() },
  getClient: vi.fn(),
}));
vi.mock("@/lib/supabase/browser", () => ({ getSupabaseBrowserClient: getClient }));

beforeEach(() => {
  vi.resetAllMocks();
  getClient.mockReturnValue({ auth });
  auth.signInWithOAuth.mockResolvedValue({ error: null });
  auth.signInWithOtp.mockResolvedValue({ error: null });
});
afterEach(cleanup);

describe("LoginForm", () => {
  it("orders demo, Google and the smaller email form without starting sign-in on render", () => {
    render(<LoginForm demoEnabled linkError={null} />);
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Try the demo", "Continue with Google", "Send link",
    ]);
    expect(screen.getByRole("button", { name: "Continue with Google" }).querySelector("svg")).not.toBeNull();
    expect(screen.getByLabelText("Or get a one-time email link")).toBeDefined();
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("uses Google OAuth and the existing callback on the current origin", async () => {
    render(<LoginForm demoEnabled={false} linkError={null} />);
    expect(screen.queryByRole("button", { name: "Try the demo" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google", options: { redirectTo: `${window.location.origin}/auth/callback` },
    }));
    expect((screen.getByRole("button", { name: "Continuing to Google…" }) as HTMLButtonElement).disabled).toBe(true);
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("shows a provider error and enables retry without changing the demo label", async () => {
    auth.signInWithOAuth.mockResolvedValue({ error: { code: "provider_disabled" } });
    render(<LoginForm demoEnabled linkError={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/Google sign-in isn't available/));
    expect((screen.getByRole("button", { name: "Continue with Google" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("button", { name: "Try the demo" })).toBeDefined();
  });

  it("handles a rejected network request with a safe error", async () => {
    auth.signInWithOAuth.mockRejectedValue(new Error("upstream detail"));
    render(<LoginForm demoEnabled={false} linkError={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/Couldn't connect to Google/));
    expect(screen.getByRole("status").textContent).not.toContain("upstream detail");
  });

  it("handles an unconfigured client", () => {
    getClient.mockReturnValue(null);
    render(<LoginForm demoEnabled={false} linkError={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(screen.getByRole("status").textContent).toBe("Sign-in isn't configured.");
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("keeps email-link sign-in working", async () => {
    render(<LoginForm demoEnabled={false} linkError={null} />);
    fireEvent.change(screen.getByLabelText("Or get a one-time email link"), { target: { value: "jordan@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    await waitFor(() => expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "jordan@example.test", options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    }));
    expect(screen.getByRole("status").textContent).toContain("Check jordan@example.test");
  });

  it("explains an OAuth callback error", () => {
    render(<LoginForm demoEnabled={false} linkError="access_denied" />);
    expect(screen.getByRole("status").textContent).toMatch(/cancelled or denied/);
  });
});
