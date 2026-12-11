import { afterEach, describe, expect, it, vi } from "vitest";
import { alertThresholds, evaluateTrialUsage, sendAlert } from "@/server/alerts";

const report = { new_members_24h: 0, trials_blocked_24h: 0, trial_voice_minutes_24h: 0, paid_voice_minutes_24h: 100_000, guest_voice_minutes_24h: 100_000 };
const env = { ALERT_WEBHOOK_URL: "https://example.test/webhook" };

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("daily trial alert thresholds", () => {
  it("uses defaults and parses configured integers", () => {
    expect(alertThresholds({})).toEqual({ newTrials: 25, trialMinutes: 300, blockedTrials: 5 });
    expect(alertThresholds({ ALERT_NEW_TRIALS_PER_DAY: " 42 ", ALERT_TRIAL_MINUTES_PER_DAY: "600", ALERT_BLOCKED_TRIALS_PER_DAY: "10" }))
      .toEqual({ newTrials: 42, trialMinutes: 600, blockedTrials: 10 });
    vi.stubEnv("ALERT_NEW_TRIALS_PER_DAY", "77");
    expect(alertThresholds().newTrials).toBe(77);
  });

  it.each(["", " ", "abc", "12oops", "2.5", "NaN", "Infinity", "1e3"])("falls back for invalid value %j", (value) => {
    expect(alertThresholds({ ALERT_NEW_TRIALS_PER_DAY: value, ALERT_TRIAL_MINUTES_PER_DAY: value, ALERT_BLOCKED_TRIALS_PER_DAY: value }))
      .toEqual({ newTrials: 25, trialMinutes: 300, blockedTrials: 5 });
  });

  it("clamps integer values to 1..100000", () => {
    expect(alertThresholds({ ALERT_NEW_TRIALS_PER_DAY: "0", ALERT_TRIAL_MINUTES_PER_DAY: "100001", ALERT_BLOCKED_TRIALS_PER_DAY: "-5" }))
      .toEqual({ newTrials: 1, trialMinutes: 100_000, blockedTrials: 1 });
  });

  it("ignores paid/guest minutes and remains quiet below all thresholds", () => {
    expect(evaluateTrialUsage({ ...report, new_members_24h: 24, trial_voice_minutes_24h: 299, trials_blocked_24h: 4 }, alertThresholds({})))
      .toEqual({ alert: false, reasons: [] });
  });

  it.each([
    ["new_members_24h", 25, "new trials"],
    ["trial_voice_minutes_24h", 300, "trial voice minutes"],
    ["trials_blocked_24h", 5, "blocked trials"],
  ] as const)("alerts at and above %s", (field, limit, label) => {
    for (const value of [limit, limit + 1]) {
      expect(evaluateTrialUsage({ ...report, [field]: value }, alertThresholds({})))
        .toEqual({ alert: true, reasons: [`${value} ${label} in the last 24 hours (alert at ${limit})`] });
    }
  });

  it("collects every triggered reason", () => {
    expect(evaluateTrialUsage({ ...report, new_members_24h: 42, trial_voice_minutes_24h: 301, trials_blocked_24h: 6 }, alertThresholds({})).reasons).toHaveLength(3);
  });
});

describe("webhook delivery", () => {
  it("does not fetch when unconfigured", async () => {
    const fetchMock = vi.fn();
    expect(await sendAlert("test", {}, fetchMock)).toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the Discord and Slack body shape and clears the timeout", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    expect(await sendAlert("test", env, fetchMock)).toBe("sent");
    expect(fetchMock).toHaveBeenCalledWith(env.ALERT_WEBHOOK_URL, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "test", text: "test" }), signal: expect.any(AbortSignal),
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("returns failed for rejected fetch and non-2xx", async () => {
    expect(await sendAlert("test", env, vi.fn().mockRejectedValue(new Error("network")))).toBe("failed");
    expect(await sendAlert("test", env, vi.fn().mockResolvedValue(new Response(null, { status: 500 })))).toBe("failed");
  });

  it("aborts at five seconds and returns failed", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<typeof fetch>().mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init!.signal!.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }));
    const pending = sendAlert("test", env, fetchMock);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(fetchMock.mock.calls[0]![1]!.signal!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toBe("failed");
    expect(vi.getTimerCount()).toBe(0);
  });
});
