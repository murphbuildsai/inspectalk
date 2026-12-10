import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireUser } = vi.hoisted(() => ({ requireUser: vi.fn() }));
vi.mock("@/server/auth", () => ({ requireUser }));
const { POST } = await import("@/app/api/account/delete/route");

const single = vi.fn();
const range = vi.fn();
const list = vi.fn();
const remove = vi.fn();
const rpc = vi.fn();
const signOut = vi.fn();
const eq = vi.fn();
const storageFrom = vi.fn(() => ({ list, remove }));
const query = { select: vi.fn(), eq, single, order: vi.fn(), range };
const supabase = { from: vi.fn(() => query), storage: { from: storageFrom }, rpc, auth: { signOut } };
const call = () => POST(new Request("http://localhost:3000/api/account/delete", { method: "POST" }));

beforeEach(() => {
  vi.clearAllMocks();
  requireUser.mockResolvedValue({ supabase, user: { id: "member-1", is_anonymous: false } });
  query.select.mockReturnValue(query);
  eq.mockReturnValue(query);
  query.order.mockReturnValue(query);
  single.mockResolvedValue({ data: { is_demo: false }, error: null });
  range.mockReset().mockResolvedValue({ data: [{ id: "inspection-1" }], error: null });
  list.mockReset().mockResolvedValue({ data: [{ name: "pho-orphan123.jpg" }], error: null });
  remove.mockReset().mockResolvedValue({ error: null });
  rpc.mockReset().mockResolvedValue({ error: null });
  signOut.mockResolvedValue({ error: null });
});

describe("POST /api/account/delete", () => {
  it("returns the authentication/request guard failure without accessing data", async () => {
    requireUser.mockResolvedValue({ error: Response.json({ error: "AUTH_REQUIRED" }, { status: 401 }) });
    expect((await call()).status).toBe(401);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it.each(["guest", "demo"])("rejects a %s before touching storage", async (kind) => {
    if (kind === "guest") requireUser.mockResolvedValue({ supabase, user: { id: "member-1", is_anonymous: true } });
    else single.mockResolvedValue({ data: { is_demo: true }, error: null });
    expect((await call()).status).toBe(403);
    expect(list).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("removes actual private objects before deleting the caller and clearing their session", async () => {
    const res = await call();
    expect(await res.json()).toEqual({ ok: true });
    expect(eq).toHaveBeenCalledWith("owner_id", "member-1");
    expect(storageFrom).toHaveBeenCalledWith("finding-photos");
    expect(remove).toHaveBeenCalledWith(["inspection-1/pho-orphan123.jpg"]);
    expect(rpc).toHaveBeenCalledWith("delete_my_account");
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(remove.mock.invocationCallOrder[0]!).toBeLessThan(rpc.mock.invocationCallOrder[0]!);
    expect(rpc.mock.invocationCallOrder[0]!).toBeLessThan(signOut.mock.invocationCallOrder[0]!);
  });

  it("paginates files before deleting so no objects are skipped", async () => {
    list.mockResolvedValueOnce({ data: Array.from({ length: 100 }, (_, i) => ({ name: `pho-file${i}.jpg` })), error: null })
      .mockResolvedValueOnce({ data: [{ name: "pho-lastfile.jpg" }], error: null });
    expect((await call()).status).toBe(200);
    expect(list).toHaveBeenNthCalledWith(2, "inspection-1", expect.objectContaining({ offset: 100 }));
    expect(list.mock.invocationCallOrder[1]!).toBeLessThan(remove.mock.invocationCallOrder[0]!);
    expect(remove.mock.calls[0]![0]).toHaveLength(100);
    expect(remove.mock.calls[1]![0]).toEqual(["inspection-1/pho-lastfile.jpg"]);
  });

  it("paginates inspections and handles empty folders", async () => {
    range.mockResolvedValueOnce({ data: Array.from({ length: 100 }, (_, i) => ({ id: `inspection-${i}` })), error: null })
      .mockResolvedValueOnce({ data: [{ id: "inspection-last" }], error: null });
    list.mockResolvedValue({ data: [], error: null });
    expect((await call()).status).toBe(200);
    expect(range).toHaveBeenNthCalledWith(2, 100, 199);
    expect(list).toHaveBeenCalledTimes(101);
    expect(remove).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledOnce();
  });

  it.each(["profile", "inspections", "list", "remove"])("stops before account deletion after a %s failure", async (step) => {
    const failure = { data: null, error: { message: "private backend detail" } };
    ({ profile: single, inspections: range, list, remove } as Record<string, typeof list>)[step]!.mockResolvedValue(failure);
    const res = await call();
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain("private backend detail");
    expect(rpc).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("keeps the session when the deletion RPC fails, allowing a retry", async () => {
    rpc.mockResolvedValue({ error: { message: "photos remain" } });
    const res = await call();
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "ACCOUNT_DELETE_FAILED" });
    expect(signOut).not.toHaveBeenCalled();
  });

  it("sanitizes a thrown storage failure", async () => {
    list.mockRejectedValue(new Error("private backend detail"));
    const res = await call();
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "ACCOUNT_DELETE_FAILED" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns success after deletion even if Auth refuses the deleted user's token", async () => {
    signOut.mockResolvedValue({ error: { status: 403 } });
    expect(await (await call()).json()).toEqual({ ok: true });
  });
});
