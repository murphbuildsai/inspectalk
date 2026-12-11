export type Tier = "guest" | "demo" | "trial" | "solo" | "pro" | "inspector" | "expired";

export type VoiceAllowance = {
  tier: Tier;
  usedMinutes: number;
  remainingMinutes: number | null;
  sessionMinutes: number;
  canStartInspections: boolean;
  trialEndsAt: string | null;
  periodEnd: string | null;
  guestMinutes: number;
  trialMinutes: number;
  planMinutes: number | null;
};

/** Whole days left until `iso` (at least 0), for "trial: 9 days left". */
export function daysLeft(iso: string | null, now = Date.now()): number {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((Date.parse(iso) - now) / 86_400_000));
}

/** Plain-language allowance line under the session buttons (D-071, D-073). `blocked` disables Start session. */
export function describeAllowance(a: VoiceAllowance, now = Date.now()): { text: string; blocked: boolean; upgrade: boolean } {
  const left = a.remainingMinutes ?? 0;
  switch (a.tier) {
    case "guest":
      return left > 0
        ? { text: `Demo: one ${a.guestMinutes}-minute voice session with Avery. Sign in with Google for a 14-day free trial.`, blocked: false, upgrade: false }
        : { text: "You've used the demo's voice session. Sign in with Google for a 14-day free trial, or keep going by hand.", blocked: true, upgrade: false };
    case "demo":
      return { text: `Demo sessions last up to ${a.guestMinutes} minutes.`, blocked: false, upgrade: false };
    case "trial": {
      const days = daysLeft(a.trialEndsAt, now);
      return left > 0
        ? { text: `Free trial: ${days} ${days === 1 ? "day" : "days"} left · ${left} of ${a.trialMinutes} voice minutes left.`, blocked: false, upgrade: false }
        : { text: "You've used the trial's voice minutes. Keep inspecting by hand, or choose a plan for more.", blocked: true, upgrade: true };
    }
    case "solo":
    case "pro":
    case "inspector": {
      const plan = a.tier === "inspector" ? "Inspector" : a.tier === "pro" ? "Pro" : "Solo";
      return left > 0
        ? { text: `${plan}: ${left} of ${a.planMinutes ?? left} voice minutes left this period. Sessions up to ${a.sessionMinutes} minutes.`, blocked: false, upgrade: false }
        : { text: `You've used this period's ${plan} voice minutes. They renew with your next billing period${a.tier === "inspector" ? "" : ", or switch plans for more"}.`, blocked: true, upgrade: a.tier !== "inspector" };
    }
    case "expired":
      return { text: "Your free trial has ended. Your inspections and reports are still here; choose a plan to use Avery and start new inspections.", blocked: true, upgrade: true };
  }
}
