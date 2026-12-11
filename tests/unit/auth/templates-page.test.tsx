import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentUser, isSupabaseConfigured, listTemplates, redirect } = vi.hoisted(() => ({ getCurrentUser: vi.fn(), isSupabaseConfigured: vi.fn(), listTemplates: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ getCurrentUser }));
vi.mock("@/lib/supabase/config", () => ({ isSupabaseConfigured }));
vi.mock("@/server/inspections/service", () => ({ listTemplates }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/components/TemplatesManager", () => ({ TemplatesManager: () => null }));
const { default: TemplatesPage } = await import("@/app/templates/page");
const maybeSingle = vi.fn();
const query = { select: vi.fn(), eq: vi.fn(), maybeSingle };
const supabase = { from: vi.fn(() => query) };

beforeEach(() => {
  vi.clearAllMocks();
  isSupabaseConfigured.mockReturnValue(true);
  getCurrentUser.mockResolvedValue({ supabase, user: { id: "member-1", is_anonymous: false } });
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  maybeSingle.mockResolvedValue({ data: { is_demo: false }, error: null });
  redirect.mockImplementation(() => { throw new Error("redirect"); });
  listTemplates.mockResolvedValue({ builtIn: [], mine: [] });
});
describe("templates page access", () => {
  it.each(["local", "signed out", "guest", "demo", "missing profile", "lookup failure"])("redirects %s to the inspection page", async (kind) => {
    if (kind === "local") isSupabaseConfigured.mockReturnValue(false);
    if (kind === "signed out") getCurrentUser.mockResolvedValue({ supabase, user: null });
    if (kind === "guest") getCurrentUser.mockResolvedValue({ supabase, user: { id: "guest", is_anonymous: true } });
    if (kind === "demo") maybeSingle.mockResolvedValue({ data: { is_demo: true }, error: null });
    if (kind === "missing profile") maybeSingle.mockResolvedValue({ data: null, error: null });
    if (kind === "lookup failure") maybeSingle.mockResolvedValue({ data: null, error: {} });
    await expect(TemplatesPage()).rejects.toThrow("redirect");
    expect(redirect).toHaveBeenCalledWith("/");
    expect(listTemplates).not.toHaveBeenCalled();
  });
  it("loads templates only for a member", async () => {
    const page = await TemplatesPage();
    expect(page.props.initialTemplates).toEqual({ builtIn: [], mine: [] });
    expect(listTemplates).toHaveBeenCalledWith(supabase);
    expect(redirect).not.toHaveBeenCalled();
  });
});
