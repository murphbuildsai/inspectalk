import { describe, expect, it, vi } from "vitest";
import type { NapsterCompanionApiConfig } from "@touchcastllc/napster-companion-api";
import { AveryController, type SdkModule } from "@/napster/avery-session";

/** MOCKED Napster Web SDK — no network, no billing. Live behaviour is verified manually. */
function setup(opts: { tokenOk?: boolean; micMuted?: boolean, heartbeatLive?: boolean } = {}) {
  let config: NapsterCompanionApiConfig | undefined;
  let getToken: (() => Promise<string>) | undefined;
  let micMuted = opts.micMuted ?? false;
  const stopAvatarTalking = vi.fn();
  const destroy = vi.fn(() => {
    config?.onAvatarReady?.(false);
    config?.onDestroy?.();
  });
  const init = vi.fn(async (gt: () => Promise<string>, cfg?: NapsterCompanionApiConfig) => {
    getToken = gt;
    config = cfg;
    return {
      destroy,
      sessionId: "sess_mock",
      muteMic: vi.fn(() => (micMuted = true)),
      unmuteMic: vi.fn(() => (micMuted = false)),
      get isMicMuted() {
        return micMuted;
      },
      stopAvatarTalking,
    } as never;
  });
  const fetchImpl = vi.fn(async (_url: string | URL | Request, req?: RequestInit) => {
    if (req?.method === "DELETE") return new Response(JSON.stringify({ ended: true }));
    if (req?.method === "PATCH") return new Response(JSON.stringify({ live: opts.heartbeatLive ?? true }));
    return opts.tokenOk === false
      ? new Response(JSON.stringify({ error: "LIVE_SESSIONS_DISABLED" }), { status: 403 })
      : new Response(JSON.stringify({ token: "tok_mock", sessionRef: "8e0b9d0a-1d3c-4a52-9a37-1e1b2f7f0c11", maxMinutes: 8 }));
  });
  const order: string[] = [];
  const beforeInit = vi.fn(() => order.push("edge-mcp"));
  const loadSdk = vi.fn(async (): Promise<SdkModule> => {
    order.push("sdk-load");
    return { NapsterCompanionApiSdk: { init } };
  });
  const controller = new AveryController({ loadSdk, fetchImpl: fetchImpl as unknown as typeof fetch, beforeInit });
  const container = {} as HTMLElement;
  return {
    controller, container, init, destroy, fetchImpl, beforeInit, order, stopAvatarTalking,
    mute: (v: boolean) => (micMuted = v),
    cfg: () => config!,
    token: () => getToken!(),
  };
}

describe("AveryController (mocked SDK)", () => {
  it("pause listening mutes the mic without ending the session; only while live (D-053)", async () => {
    const t = setup();
    expect(t.controller.setListeningPaused(true)).toBe(false); // idle: nothing to mute
    await t.controller.start(t.container);
    expect(t.controller.setListeningPaused(true)).toBe(false); // starting, not live yet
    t.cfg().onAvatarReady?.(true);
    expect(t.controller.setListeningPaused(true)).toBe(true);
    expect(t.controller.getState()).toMatchObject({ phase: "live", micPaused: true });
    expect(t.controller.setListeningPaused(false)).toBe(true);
    expect(t.controller.getState().micPaused).toBe(false);
    t.controller.setListeningPaused(true);
    await t.controller.end();
    expect(t.controller.getState()).toMatchObject({ phase: "idle", micPaused: false });
  });

  it("mirrors the SDK mic state when Avery goes live, so a muted start shows Resume listening", async () => {
    const t = setup({ micMuted: true });
    await t.controller.start(t.container);
    t.cfg().onAvatarReady?.(true);
    await Promise.resolve();
    expect(t.controller.getState()).toMatchObject({ phase: "live", micPaused: true });
    expect(t.controller.getState().events.some((e) => e.label.includes("Microphone is muted"))).toBe(true);
    expect(t.controller.setListeningPaused(false)).toBe(true);
    expect(t.controller.getState().micPaused).toBe(false);
  });

  it("stop talking interrupts Avery only while live; the SDK keeps its own controls (D-054)", async () => {
    const t = setup();
    await t.controller.start(t.container);
    t.controller.stopTalking();
    expect(t.stopAvatarTalking).not.toHaveBeenCalled();
    t.cfg().onAvatarReady?.(true);
    t.controller.stopTalking();
    expect(t.stopAvatarTalking).toHaveBeenCalledTimes(1);
    expect(t.cfg().features).toBeUndefined();
    await t.controller.end();
  });

  it("mirrors a mute made with the SDK's own button, and ends at the server time limit", async () => {
    vi.useFakeTimers();
    try {
      const t = setup();
      await t.controller.start(t.container);
      await t.token(); // server says maxMinutes: 8
      t.cfg().onAvatarReady?.(true);
      await Promise.resolve();
      expect(t.controller.getState().micPaused).toBe(false);
      t.mute(true); // the SDK's mic button
      vi.advanceTimersByTime(1000);
      expect(t.controller.getState().micPaused).toBe(true);
      vi.advanceTimersByTime(8 * 60_000);
      expect(t.destroy).toHaveBeenCalled();
      expect(t.controller.getState().phase).toBe("idle");
    } finally {
      vi.useRealTimers();
    }
  });

  it("sends a heartbeat while live and ends when the server says the session is over (D-073)", async () => {
    vi.useFakeTimers();
    try {
      const t = setup({ heartbeatLive: false });
      await t.controller.start(t.container);
      await t.token();
      t.cfg().onAvatarReady?.(true);
      await vi.advanceTimersByTimeAsync(10);
      const beats = t.fetchImpl.mock.calls.filter(([, r]) => (r as RequestInit)?.method === "PATCH");
      expect(beats).toHaveLength(1);
      expect(JSON.parse(String((beats[0]![1] as RequestInit).body))).toEqual({ sessionRef: "8e0b9d0a-1d3c-4a52-9a37-1e1b2f7f0c11" });
      await vi.advanceTimersByTimeAsync(10);
      expect(t.destroy).toHaveBeenCalled();
      expect(t.controller.getState().phase).toBe("idle");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps beating every minute while the server says live, and stops after end()", async () => {
    vi.useFakeTimers();
    try {
      const t = setup();
      await t.controller.start(t.container);
      await t.token();
      t.cfg().onAvatarReady?.(true);
      await vi.advanceTimersByTimeAsync(3 * 60_000 + 10);
      const count = () => t.fetchImpl.mock.calls.filter(([, r]) => (r as RequestInit)?.method === "PATCH").length;
      expect(count()).toBe(4); // right away, then at 1, 2 and 3 minutes
      await t.controller.end();
      await vi.advanceTimersByTimeAsync(3 * 60_000);
      expect(count()).toBe(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does nothing until start() is called explicitly", () => {
    const t = setup();
    expect(t.init).not.toHaveBeenCalled();
    expect(t.fetchImpl).not.toHaveBeenCalled();
    expect(t.controller.getState().phase).toBe("idle");
  });

  it("registers Edge MCP before initializing the SDK, with an inline layout", async () => {
    const t = setup();
    await t.controller.start(t.container);
    expect(t.order).toEqual(["edge-mcp", "sdk-load"]);
    expect(t.cfg().layout).toEqual({ type: "inline", mountContainer: t.container });
    expect(typeof t.init.mock.calls[0]![0]).toBe("function"); // getToken function, never a string
  });

  it("prevents duplicate initialization", async () => {
    const t = setup();
    const [a, b] = await Promise.all([t.controller.start(t.container), t.controller.start(t.container)]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect(t.init).toHaveBeenCalledTimes(1);
    await t.controller.start(t.container);
    expect(t.init).toHaveBeenCalledTimes(1);
  });

  it("getToken calls the server endpoint with the client header and returns the token", async () => {
    const t = setup();
    await t.controller.start(t.container);
    await expect(t.token()).resolves.toBe("tok_mock");
    const [url, req] = t.fetchImpl.mock.calls[0]!;
    expect(url).toBe("/api/napster/session");
    expect(req).toMatchObject({ method: "POST", headers: { "x-sitescribe-client": "sitescribe-web" } });
  });

  it("goes live on onAvatarReady(true) and tracks SDK status", async () => {
    const t = setup();
    await t.controller.start(t.container);
    t.cfg().onSessionStatusChange?.("loading");
    t.cfg().onAvatarReady?.(true);
    t.cfg().onSessionStatusChange?.("readyVideo");
    expect(t.controller.getState()).toMatchObject({ phase: "live", sdkStatus: "readyVideo" });
  });

  it("end() destroys the SDK instance and releases the server session", async () => {
    const t = setup();
    await t.controller.start(t.container);
    await t.token();
    t.cfg().onAvatarReady?.(true);
    await t.controller.end();
    expect(t.destroy).toHaveBeenCalledTimes(1);
    await vi.waitFor(() =>
      expect(t.fetchImpl.mock.calls.some(([, r]) => (r as RequestInit)?.method === "DELETE")).toBe(true),
    );
    expect(t.controller.getState().phase).toBe("idle");
    await t.controller.end(); // idempotent
    expect(t.destroy).toHaveBeenCalledTimes(1);
  });

  it("can start again after ending (no leaked instance)", async () => {
    const t = setup();
    await t.controller.start(t.container);
    await t.controller.end();
    await t.controller.start(t.container);
    expect(t.init).toHaveBeenCalledTimes(2);
  });

  it("surfaces a token failure as an error state (SDK fires onDestroy before onError)", async () => {
    const t = setup({ tokenOk: false });
    await t.controller.start(t.container);
    let thrown: unknown;
    try {
      await t.token();
    } catch (e) {
      thrown = e;
    }
    t.cfg().onDestroy?.();
    t.cfg().onError?.(thrown as Error);
    const s = t.controller.getState();
    expect(s.phase).toBe("error");
    expect(s.error).toMatch(/disabled/i);
  });

  it("handles a session that drops on its own (server/credit end)", async () => {
    const t = setup();
    await t.controller.start(t.container);
    t.cfg().onAvatarReady?.(true);
    const err = Object.assign(new Error("ended"), { name: "ConnectionError", context: { reason: "no_credits_left" } });
    t.cfg().onError?.(err);
    t.cfg().onDestroy?.();
    expect(t.controller.getState()).toMatchObject({ phase: "error" });
    expect(t.controller.getState().error).toMatch(/credits/i);
  });

  it("shows the real getUserMedia error name instead of a generic 'blocked' message", async () => {
    const t = setup();
    await t.controller.start(t.container);
    const err = Object.assign(new Error("Failed to access user media"), {
      name: "MediaError",
      context: { name: "NotReadableError", error: { name: "NotReadableError", message: "Could not start audio source" } },
    });
    t.cfg().onError?.(err);
    expect(t.controller.getState().error).toMatch(/NotReadableError.*Could not start audio source/);
  });

  it("init failure leaves the controller retryable", async () => {
    const t = setup();
    t.init.mockRejectedValueOnce(Object.assign(new Error("SDK is already initialized"), { name: "SdkError" }));
    expect(await t.controller.start(t.container)).toBe(false);
    expect(t.controller.getState().phase).toBe("error");
    expect(await t.controller.start(t.container)).toBe(true);
  });
});
