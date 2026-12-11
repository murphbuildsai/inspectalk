import "server-only";
import { z } from "zod";

export const trialUsageReportSchema = z.object({
  new_members_24h: z.number().int().nonnegative(),
  trials_blocked_24h: z.number().int().nonnegative(),
  trial_voice_minutes_24h: z.number().int().nonnegative(),
  paid_voice_minutes_24h: z.number().int().nonnegative(),
  guest_voice_minutes_24h: z.number().int().nonnegative(),
});

export type TrialUsageReport = z.infer<typeof trialUsageReportSchema>;

function threshold(value: string | undefined, fallback: number): number {
  if (!value?.trim() || !/^[+-]?\d+$/.test(value.trim())) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return fallback;
  return Math.min(100_000, Math.max(1, parsed));
}

export function alertThresholds(env: Record<string, string | undefined> = process.env) {
  return {
    newTrials: threshold(env.ALERT_NEW_TRIALS_PER_DAY, 25),
    trialMinutes: threshold(env.ALERT_TRIAL_MINUTES_PER_DAY, 300),
    blockedTrials: threshold(env.ALERT_BLOCKED_TRIALS_PER_DAY, 5),
  };
}

export function evaluateTrialUsage(report: TrialUsageReport, thresholds: ReturnType<typeof alertThresholds>) {
  const reasons: string[] = [];
  if (report.new_members_24h >= thresholds.newTrials) {
    reasons.push(`${report.new_members_24h} new trials in the last 24 hours (alert at ${thresholds.newTrials})`);
  }
  if (report.trial_voice_minutes_24h >= thresholds.trialMinutes) {
    reasons.push(`${report.trial_voice_minutes_24h} trial voice minutes in the last 24 hours (alert at ${thresholds.trialMinutes})`);
  }
  if (report.trials_blocked_24h >= thresholds.blockedTrials) {
    reasons.push(`${report.trials_blocked_24h} blocked trials in the last 24 hours (alert at ${thresholds.blockedTrials})`);
  }
  return { alert: reasons.length > 0, reasons };
}

export async function sendAlert(
  text: string,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<"sent" | "not_configured" | "failed"> {
  const url = env.ALERT_WEBHOOK_URL?.trim();
  if (!url) return "not_configured";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text, text }),
      signal: controller.signal,
    });
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  } finally {
    clearTimeout(timeout);
  }
}
