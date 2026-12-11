import { describe, expect, it } from "vitest";
import { daysLeft, describeAllowance, type VoiceAllowance } from "@/components/voice-allowance";

const NOW = Date.parse("2026-12-11T12:00:00Z");
const base: VoiceAllowance = {
  tier: "trial", usedMinutes: 0, remainingMinutes: 60, sessionMinutes: 30, canStartInspections: true,
  trialEndsAt: "2026-12-20T12:00:00Z", periodEnd: null, guestMinutes: 3, trialMinutes: 60, planMinutes: null,
};

describe("describeAllowance (D-071, D-073)", () => {
  it("guest: one short session, then blocked with a trial nudge", () => {
    expect(describeAllowance({ ...base, tier: "guest", remainingMinutes: 3 }, NOW).blocked).toBe(false);
    const used = describeAllowance({ ...base, tier: "guest", remainingMinutes: 0 }, NOW);
    expect(used).toMatchObject({ blocked: true });
    expect(used.text).toMatch(/14-day free trial/);
  });

  it("trial: days and minutes left; blocked with an upgrade link when minutes run out", () => {
    expect(describeAllowance({ ...base, usedMinutes: 20, remainingMinutes: 40 }, NOW).text).toMatch(/9 days left · 40 of 60 voice minutes left/);
    expect(describeAllowance({ ...base, remainingMinutes: 0 }, NOW)).toMatchObject({ blocked: true, upgrade: true });
  });

  it("paid plans show the period's minutes; Solo and Pro users who run out can upgrade", () => {
    expect(describeAllowance({ ...base, tier: "pro", remainingMinutes: 550, planMinutes: 600 }, NOW).text).toMatch(/Pro: 550 of 600/);
    expect(describeAllowance({ ...base, tier: "solo", remainingMinutes: 0, planMinutes: 150 }, NOW)).toMatchObject({ blocked: true, upgrade: true });
    expect(describeAllowance({ ...base, tier: "pro", remainingMinutes: 0, planMinutes: 600 }, NOW)).toMatchObject({ blocked: true, upgrade: true });
  });

  it("Inspector shows its allowance and blocks at zero without an upgrade", () => {
    const inspector = { ...base, tier: "inspector" as const, remainingMinutes: 1800, planMinutes: 2000, sessionMinutes: 240 };
    const available = describeAllowance(inspector, NOW);
    expect(available.text).toMatch(/^Inspector:/);
    expect(available.text).toContain("of 2000");
    expect(available.blocked).toBe(false);
    expect(describeAllowance({ ...inspector, remainingMinutes: 0 }, NOW)).toMatchObject({ blocked: true, upgrade: false });
  });

  it("expired trial is read-only with a link to plans; demo is never blocked", () => {
    const out = describeAllowance({ ...base, tier: "expired", remainingMinutes: 0, canStartInspections: false }, NOW);
    expect(out).toMatchObject({ blocked: true, upgrade: true });
    expect(out.text).toMatch(/still here/);
    expect(describeAllowance({ ...base, tier: "demo", remainingMinutes: null }, NOW).blocked).toBe(false);
  });

  it("daysLeft rounds up and never goes below zero", () => {
    expect(daysLeft("2026-12-11T13:00:00Z", NOW)).toBe(1);
    expect(daysLeft("2026-12-01T00:00:00Z", NOW)).toBe(0);
    expect(daysLeft(null, NOW)).toBe(0);
  });
});
