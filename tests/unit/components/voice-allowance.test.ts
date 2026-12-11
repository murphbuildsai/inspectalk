import { describe, expect, it } from "vitest";
import { describeAllowance, type VoiceAllowance } from "@/components/voice-allowance";

const base: VoiceAllowance = { tier: "free", usedMinutes: 0, remainingMinutes: 15, guestMinutes: 3, trialMinutes: 15, sessionMinutes: 8 };

describe("describeAllowance (D-071)", () => {
  it("guest: one short session, then blocked with a sign-in nudge", () => {
    expect(describeAllowance({ ...base, tier: "guest", remainingMinutes: 3 })).toMatchObject({ blocked: false });
    const used = describeAllowance({ ...base, tier: "guest", usedMinutes: 1, remainingMinutes: 0 });
    expect(used.blocked).toBe(true);
    expect(used.text).toMatch(/Sign in with Google/);
  });

  it("free member: shows minutes left, blocks at zero but keeps manual inspecting open", () => {
    expect(describeAllowance({ ...base, usedMinutes: 6, remainingMinutes: 9 }).text).toMatch(/9 of 15 minutes left/);
    const out = describeAllowance({ ...base, usedMinutes: 15, remainingMinutes: 0 });
    expect(out.blocked).toBe(true);
    expect(out.text).toMatch(/by hand/);
  });

  it("pro and shared demo are never blocked by the allowance line", () => {
    expect(describeAllowance({ ...base, tier: "pro", remainingMinutes: null }).blocked).toBe(false);
    expect(describeAllowance({ ...base, tier: "demo", remainingMinutes: null }).blocked).toBe(false);
  });
});
