// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const { clientMock } = vi.hoisted(() => ({ clientMock: vi.fn() }));
vi.mock("@/lib/supabase/browser", () => ({ getSupabaseBrowserClient: clientMock }));
import { PricingAccountLink } from "@/components/PricingAccountLink";

function withSession(user: { is_anonymous?: boolean } | null) {
  return { auth: { getSession: async () => ({ data: { session: user ? { user } : null }, error: null }) } };
}

beforeEach(() => clientMock.mockReset());
afterEach(cleanup);

describe("PricingAccountLink", () => {
  it("shows Back to app for a signed-in member", async () => {
    clientMock.mockReturnValue(withSession({ is_anonymous: false }));
    render(<PricingAccountLink />);
    expect((await screen.findByRole("link", { name: "Back to app" })).getAttribute("href")).toBe("/");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it.each([["signed-out visitors", withSession(null)], ["guests", withSession({ is_anonymous: true })], ["local mode", null]])("keeps Sign in for %s", async (_label, client) => {
    clientMock.mockReturnValue(client);
    render(<PricingAccountLink />);
    await Promise.resolve();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(screen.queryByRole("link", { name: "Back to app" })).toBeNull();
  });
});
