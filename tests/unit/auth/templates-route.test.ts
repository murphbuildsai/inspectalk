import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildTemplateRooms } from "@/domain/templates";
import { createInspection } from "@/domain/operations";
import { applyOperation } from "@/domain/backend";
import { WESTBROOK_RESIDENCE } from "@/domain/westbrook";

const { requireUser } = vi.hoisted(() => ({ requireUser: vi.fn() }));
vi.mock("@/server/auth", () => ({ requireUser }));
const { GET, POST } = await import("@/app/api/templates/route");
const { PUT, DELETE } = await import("@/app/api/templates/[id]/route");

const id = "3e337823-5457-42cd-bc11-82f792a7d817";
const input = { name: "My template", description: "Checklist", rooms: [{ name: "Bedroom", items: ["Windows"] }] };
const template = { id, name: input.name, description: input.description, type: "custom", rooms: buildTemplateRooms(input.rooms) };
const profileResult = vi.fn();
const countResult = vi.fn();
const writeResult = vi.fn();
const inspectionResult = vi.fn();
const listResult = vi.fn();
const query = { select: vi.fn(), eq: vi.fn(), is: vi.fn(), insert: vi.fn(), update: vi.fn(), delete: vi.fn(), single: writeResult, maybeSingle: writeResult, order: vi.fn(), limit: listResult };
const profile = { select: vi.fn(), eq: vi.fn(), maybeSingle: profileResult };
const inspections = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn(), maybeSingle: inspectionResult };
const supabase = { from: vi.fn() };
const request = (method: string, body?: unknown) => new Request("http://localhost:3000/api/templates", { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const context = (value = id) => ({ params: Promise.resolve({ id: value }) });

beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({ supabase, user: { id: "member-1", is_anonymous: false } });
  profile.select.mockReturnValue(profile);
  profile.eq.mockReturnValue(profile);
  profileResult.mockResolvedValue({ data: { is_demo: false }, error: null });
  countResult.mockResolvedValue({ count: 0, error: null });
  query.select.mockImplementation((_columns, options) => options?.head ? { eq: countResult } : query);
  for (const fn of [query.eq, query.is, query.insert, query.update, query.delete, query.order]) fn.mockReturnValue(query);
  writeResult.mockResolvedValue({ data: template, error: null });
  listResult.mockResolvedValue({ data: [], error: null });
  for (const fn of [inspections.select, inspections.eq, inspections.order, inspections.limit]) fn.mockReturnValue(inspections);
  const state = createInspection(WESTBROOK_RESIDENCE, { actor: "inspector", now: "2026-12-10T12:00:00Z" });
  inspectionResult.mockResolvedValue({ data: { id: state.id, version: state.version, status: state.status, state }, error: null });
  supabase.from.mockImplementation((table) => table === "profiles" ? profile : table === "inspections" ? inspections : query);
});

describe("template routes with the real persistence service and mocked Supabase", () => {
  it.each(["GET", "POST", "PUT", "DELETE"])("returns 401 and no-store for signed-out %s", async (method) => {
    requireUser.mockResolvedValue({ error: Response.json({ error: "AUTH_REQUIRED" }, { status: 401 }) });
    const response = method === "GET" ? await GET(request(method)) : method === "POST" ? await POST(request(method, input)) : method === "PUT" ? await PUT(request(method, input), context()) : await DELETE(request(method), context());
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(supabase.from).not.toHaveBeenCalled();
  });
  it.each(["guest", "demo", "missing"])("blocks %s accounts from every mutation", async (kind) => {
    if (kind === "guest") requireUser.mockResolvedValue({ supabase, user: { id: "member-1", is_anonymous: true } });
    else profileResult.mockResolvedValue({ data: kind === "demo" ? { is_demo: true } : null, error: null });
    for (const response of [await POST(request("POST", input)), await PUT(request("PUT", input), context()), await DELETE(request("DELETE"), context())]) {
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "MEMBER_ACCOUNT_REQUIRED" });
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
    expect(query.insert).not.toHaveBeenCalled();
    expect(query.update).not.toHaveBeenCalled();
    expect(query.delete).not.toHaveBeenCalled();
  });
  it("creates a custom template with the authenticated owner and null organization", async () => {
    const response = await POST(request("POST", input));
    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ template });
    expect(query.insert).toHaveBeenCalledWith({ name: input.name, description: input.description, rooms: template.rooms, type: "custom", owner_id: "member-1", org_id: null });
  });
  it("copies base rooms plus items and rooms added during the caller's current inspection", async () => {
    const ctx = { actor: "inspector" as const, now: "2026-12-10T12:00:00Z" };
    let state = createInspection(WESTBROOK_RESIDENCE, ctx);
    for (const [op, value] of [["selectRoom", { roomId: "bedroom" }], ["addChecklistItem", { label: "Closet door" }], ["addRoom", { name: "Laundry" }]] as const) {
      const result = applyOperation(state, WESTBROOK_RESIDENCE, { op, input: value, actor: "inspector" }, ctx.now);
      if (!result.ok) throw new Error(result.message);
      state = result.inspection;
    }
    inspectionResult.mockResolvedValue({ data: { id: state.id, version: state.version, status: state.status, state }, error: null });
    expect((await POST(request("POST", { name: "Saved current", fromCurrentInspection: true }))).status).toBe(201);
    const inserted = query.insert.mock.calls[0]![0];
    expect(inserted.rooms.find((room: { name: string }) => room.name === "Bedroom").checklist).toContainEqual({ id: "closet-door", label: "Closet door" });
    expect(inserted.rooms.find((room: { name: string }) => room.name === "Laundry").checklist.length).toBeGreaterThan(0);
    expect(inspections.eq).toHaveBeenCalledWith("owner_id", "member-1");
    expect(inserted).not.toHaveProperty("findings");
  });
  it("rejects over-limit copies without silently dropping items", async () => {
    const state = createInspection(WESTBROOK_RESIDENCE, { actor: "inspector", now: "2026-12-10T12:00:00Z" });
    state.property = { ...WESTBROOK_RESIDENCE, rooms: [{ ...WESTBROOK_RESIDENCE.rooms[0]!, checklist: Array.from({ length: 31 }, (_, i) => ({ id: `item-${i}`, label: `Item ${i}` })) }] };
    inspectionResult.mockResolvedValue({ data: { id: state.id, version: state.version, status: state.status, state }, error: null });
    const response = await POST(request("POST", { name: "Copy", fromCurrentInspection: true }));
    expect(response.status).toBe(400);
    expect(query.insert).not.toHaveBeenCalled();
  });
  it.each(["builtin-move-out", "invalid"])("refuses PUT/DELETE for %s", async (value) => {
    expect((await PUT(request("PUT", input), context(value))).status).toBe(400);
    expect((await DELETE(request("DELETE"), context(value))).status).toBe(400);
    expect(query.update).not.toHaveBeenCalled();
    expect(query.delete).not.toHaveBeenCalled();
  });
  it("updates only the owner's template and never writes inspections", async () => {
    expect((await PUT(request("PUT", input), context())).status).toBe(200);
    expect(query.eq).toHaveBeenCalledWith("owner_id", "member-1");
    expect(query.eq).toHaveBeenCalledWith("id", id);
    expect(query.is).toHaveBeenCalledWith("org_id", null);
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ type: "custom", name: input.name, rooms: template.rooms }));
    expect(supabase.from).not.toHaveBeenCalledWith("inspections");
  });
  it("deletes only the owner's template and returns 404 for missing/other-owner rows", async () => {
    expect(await (await DELETE(request("DELETE"), context())).json()).toEqual({ ok: true });
    expect(query.eq).toHaveBeenCalledWith("owner_id", "member-1");
    expect(query.is).toHaveBeenCalledWith("org_id", null);
    writeResult.mockResolvedValue({ data: null, error: null });
    expect((await DELETE(request("DELETE"), context())).status).toBe(404);
    expect((await PUT(request("PUT", input), context())).status).toBe(404);
  });
  it("rejects invalid JSON and fields, including copying through PUT", async () => {
    expect((await POST(new Request("http://localhost:3000/api/templates", { method: "POST", body: "{" }))).status).toBe(400);
    expect((await POST(request("POST", { ...input, owner_id: "other" }))).status).toBe(400);
    expect((await PUT(request("PUT", { name: "Copy", fromCurrentInspection: true }), context())).status).toBe(400);
    expect(query.insert).not.toHaveBeenCalled();
    expect(query.update).not.toHaveBeenCalled();
  });
  it("returns TEMPLATE_LIMIT at 50 and maps the concurrent-insert database guard", async () => {
    countResult.mockResolvedValue({ count: 50, error: null });
    const response = await POST(request("POST", input));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "TEMPLATE_LIMIT" });
    expect(query.insert).not.toHaveBeenCalled();
    countResult.mockResolvedValue({ count: 49, error: null });
    writeResult.mockResolvedValue({ data: null, error: { message: "TEMPLATE_LIMIT" } });
    expect((await POST(request("POST", input))).status).toBe(403);
  });
  it("sanitizes database and thrown failures and never caches them", async () => {
    writeResult.mockResolvedValue({ error: { message: "private database detail" } });
    for (const response of [await POST(request("POST", input)), await PUT(request("PUT", input), context()), await DELETE(request("DELETE"), context())]) {
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: "TEMPLATE_REQUEST_FAILED" });
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
    profileResult.mockRejectedValue(new Error("private detail"));
    expect(await (await POST(request("POST", input))).json()).toEqual({ error: "TEMPLATE_REQUEST_FAILED" });
  });
  it("fails closed on a profile or count lookup failure", async () => {
    profileResult.mockResolvedValue({ data: null, error: { message: "private detail" } });
    expect((await POST(request("POST", input))).status).toBe(500);
    profileResult.mockResolvedValue({ data: { is_demo: false }, error: null });
    countResult.mockResolvedValue({ count: null, error: { message: "private detail" } });
    expect((await POST(request("POST", input))).status).toBe(500);
    expect(query.insert).not.toHaveBeenCalled();
  });
  it("lists templates and reports a failed load explicitly", async () => {
    const response = await GET(request("GET"));
    expect(response.status).toBe(200);
    expect((await response.json()).builtIn.length).toBeGreaterThan(0);
    listResult.mockResolvedValue({ data: null, error: { message: "private detail" } });
    const failure = await GET(request("GET"));
    expect(failure.status).toBe(500);
    expect(await failure.json()).toEqual({ error: "TEMPLATE_REQUEST_FAILED" });
  });
});
