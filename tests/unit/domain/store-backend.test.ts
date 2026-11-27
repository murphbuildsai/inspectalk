import { describe, expect, it, vi } from "vitest";
import { LocalBackend, applyOperation, type ApplyRequest, type ApplyResponse, type InspectionBackend } from "@/domain/backend";
import { createInspection } from "@/domain/operations";
import { InspectionStore } from "@/domain/store";
import type { Inspection } from "@/domain/types";
import { WESTBROOK_RESIDENCE as P } from "@/domain/westbrook";

const now = () => "2026-11-27T10:00:00.000Z";

/** MOCKED remote backend: an in-memory "server" holding the authoritative copy. */
class FakeServer implements InspectionBackend {
  readonly mode = "cloud" as const;
  calls: ApplyRequest[] = [];
  constructor(public serverCopy: Inspection) {}
  async apply(_current: Inspection, req: ApplyRequest): Promise<ApplyResponse> {
    this.calls.push(req);
    await new Promise((r) => setTimeout(r, 1));
    if (req.expectedVersion !== this.serverCopy.version) return { kind: "conflict", current: this.serverCopy };
    const result = applyOperation(this.serverCopy, P, req, now());
    if (result.ok) this.serverCopy = result.inspection;
    return { kind: "result", result };
  }
}

function seeded() {
  return { ...createInspection(P, { actor: "inspector", now: now() }), id: "11111111-1111-4111-8111-111111111111" };
}

describe("InspectionStore with a backend", () => {
  it("uses the local engine by default", async () => {
    const store = new InspectionStore(P, now);
    const r = await store.selectRoom({ roomId: "kitchen" }, "inspector", "manual-ui");
    expect(r.ok).toBe(true);
    expect(store.getState().mode).toBe("local");
  });

  it("adopts the server's authoritative result", async () => {
    const server = new FakeServer(seeded());
    const store = new InspectionStore(P, now);
    store.connect(server, server.serverCopy);
    await store.selectRoom({ roomId: "kitchen" }, "avery", "agent-tool");
    expect(store.getState().inspection).toBe(server.serverCopy);
    expect(store.getState().mode).toBe("cloud");
  });

  it("serializes concurrent operations so versions never race", async () => {
    const server = new FakeServer(seeded());
    const store = new InspectionStore(P, now);
    store.connect(server, server.serverCopy);
    const [a, b] = await Promise.all([
      store.selectRoom({ roomId: "kitchen" }, "inspector", "manual-ui"),
      store.recordFinding({ description: "Scratched cabinet door", severity: "minor" }, "avery", "agent-tool"),
    ]);
    expect(a.ok && b.ok).toBe(true);
    expect(server.calls.map((c) => c.expectedVersion)).toEqual([0, 1]);
    expect(store.getState().inspection.findings).toHaveLength(1);
  });

  it("on a version conflict, adopts the newer state and retries once against it", async () => {
    const server = new FakeServer(seeded());
    const store = new InspectionStore(P, now);
    store.connect(server, server.serverCopy);
    // Another device selects the kitchen directly on the server.
    const other = applyOperation(server.serverCopy, P, { op: "selectRoom", input: { roomId: "kitchen" }, actor: "inspector" }, now());
    if (!other.ok) throw new Error("setup");
    server.serverCopy = other.inspection;

    const r = await store.recordFinding({ description: "Chipped countertop", severity: "cosmetic" }, "avery", "agent-tool");
    expect(r.ok).toBe(true);
    expect(server.calls.map((c) => c.expectedVersion)).toEqual([0, 1]);
    expect(store.getState().inspection.findings[0]).toMatchObject({ roomId: "kitchen" });
    expect(store.getState().activity.some((e) => e.channel === "sync")).toBe(true);
  });

  it("reports an explicit failure (nothing saved) when the server is unreachable", async () => {
    const store = new InspectionStore(P, now);
    const broken: InspectionBackend = { mode: "cloud", apply: vi.fn(async () => { throw new Error("offline"); }) };
    store.connect(broken, seeded());
    const r = await store.selectRoom({ roomId: "kitchen" }, "avery", "agent-tool");
    expect(r).toMatchObject({ ok: false, code: "UNAVAILABLE" });
    if (!r.ok) expect(r.message).toMatch(/Nothing was saved/);
    expect(store.getState().inspection.activeRoomId).toBeNull();
  });

  it("replaceInspection only accepts strictly newer versions", () => {
    const store = new InspectionStore(P, now);
    const base = seeded();
    store.connect(new LocalBackend(P, now), base);
    expect(store.replaceInspection({ ...base, version: 0 })).toBe(false);
    expect(store.replaceInspection({ ...base, version: 3, activeRoomId: "bathroom" })).toBe(true);
    expect(store.getState().inspection.activeRoomId).toBe("bathroom");
    expect(store.replaceInspection({ ...base, version: 2 })).toBe(false);
  });
});
