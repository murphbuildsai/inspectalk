import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { adminMock, rpcMock } = vi.hoisted(() => ({ adminMock: vi.fn(), rpcMock: vi.fn() }));
vi.mock("@/server/billing/stripe", () => ({ billingAdminClient: adminMock }));
import { GET, dynamic, runtime } from "@/app/api/cron/trial-usage/route";

const report = { new_members_24h: 1, trials_blocked_24h: 0, trial_voice_minutes_24h: 10, paid_voice_minutes_24h: 20, guest_voice_minutes_24h: 3 };
const fetchMock = vi.fn();
function request(auth: string | null = "Bearer test-secret") {
  return new Request("https://example.test/api/cron/trial-usage", { headers: auth === null ? {} : { Authorization: auth } });
}

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "test-secret");
  vi.stubEnv("ALERT_WEBHOOK_URL", "https://example.test/webhook");
  for (const key of ["ALERT_NEW_TRIALS_PER_DAY", "ALERT_TRIAL_MINUTES_PER_DAY", "ALERT_BLOCKED_TRIALS_PER_DAY"]) vi.stubEnv(key, undefined);
  adminMock.mockReset().mockReturnValue({ rpc: rpcMock });
  rpcMock.mockReset().mockResolvedValue({ data: [report], error: null });
  fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("trial usage cron", () => {
  it.each([null, "Bearer wrong", "Bearer best-secret", "Bearer tést-secret"])("rejects missing/wrong authorization %j", async (auth) => {
    const response = await GET(request(auth));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "UNAUTHORIZED" });
    expect(adminMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([undefined, ""])("rejects an unset/empty cron secret", async (secret) => {
    vi.stubEnv("CRON_SECRET", secret);
    expect((await GET(request())).status).toBe(401);
    expect(adminMock).not.toHaveBeenCalled();
  });

  it("returns 503 when admin configuration is missing", async () => {
    adminMock.mockReturnValue(null);
    const response = await GET(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "NOT_CONFIGURED" });
  });

  it.each([
    { data: null, error: { message: "RPC error" } },
    { data: [], error: null },
    { data: [report, report], error: null },
    { data: [{ ...report, new_members_24h: "42" }], error: null },
    { data: [{ ...report, trials_blocked_24h: -1 }], error: null },
    { data: [{ ...report, trial_voice_minutes_24h: 1.5 }], error: null },
    { data: [{}], error: null },
  ])("rejects failed or malformed reports: %j", async (result) => {
    rpcMock.mockResolvedValue(result);
    const response = await GET(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "REPORT_FAILED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("handles thrown RPC errors", async () => {
    rpcMock.mockRejectedValue(new Error("network"));
    const response = await GET(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "REPORT_FAILED" });
  });

  it("returns an uncached report without sending below thresholds", async () => {
    const response = await GET(request());
    expect(runtime).toBe("nodejs");
    expect(dynamic).toBe("force-dynamic");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ alert: false, reasons: [], report, delivery: "not_needed" });
    expect(rpcMock).toHaveBeenCalledWith("trial_usage_report");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("sends a threshold alert and logs only numeric aggregates", async () => {
    rpcMock.mockResolvedValue({ data: [{ ...report, new_members_24h: 42 }], error: null });
    const response = await GET(request());
    const reason = "42 new trials in the last 24 hours (alert at 25)";
    const text = `Inspectalk trial alert: ${reason}. Dashboard: https://supabase.com/dashboard/project/wfmrvhimqjhdrdqacfbu`;
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ alert: true, reasons: [reason], report: { ...report, new_members_24h: 42 }, delivery: "sent" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ content: text, text });
    expect(console.warn).toHaveBeenCalledExactlyOnceWith("42 0 10 20 3");
  });

  it.each(["not_configured", "failed"])("still returns 200 when delivery is %s", async (delivery) => {
    vi.stubEnv("ALERT_NEW_TRIALS_PER_DAY", "1");
    if (delivery === "not_configured") vi.stubEnv("ALERT_WEBHOOK_URL", undefined);
    else fetchMock.mockRejectedValue(new Error("network"));
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ alert: true, delivery });
    expect(console.warn).toHaveBeenCalledExactlyOnceWith("1 0 10 20 3");
  });
});
