import { timingSafeEqual } from "node:crypto";
import { alertThresholds, evaluateTrialUsage, sendAlert, trialUsageReportSchema } from "@/server/alerts";
import { billingAdminClient } from "@/server/billing/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get("Authorization") ?? "", "utf8");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`, "utf8");
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return json({ error: "UNAUTHORIZED" }, 401);
  }

  let report;
  try {
    const admin = billingAdminClient();
    if (!admin) return json({ error: "NOT_CONFIGURED" }, 503);
    const { data, error } = await admin.rpc("trial_usage_report");
    if (error) return json({ error: "REPORT_FAILED" }, 503);
    const parsed = trialUsageReportSchema.array().length(1).safeParse(data);
    if (!parsed.success) return json({ error: "REPORT_FAILED" }, 503);
    report = parsed.data[0];
    if (!report) return json({ error: "REPORT_FAILED" }, 503);
  } catch {
    return json({ error: "REPORT_FAILED" }, 503);
  }

  const { alert, reasons } = evaluateTrialUsage(report, alertThresholds());
  let delivery: Awaited<ReturnType<typeof sendAlert>> | "not_needed" = "not_needed";
  if (alert) {
    delivery = await sendAlert("Inspectalk trial alert: " + reasons.join("; ") + ". Dashboard: https://supabase.com/dashboard/project/wfmrvhimqjhdrdqacfbu");
    // Numeric aggregates only: new members, blocked trials, trial/paid/guest minutes.
    console.warn(`${report.new_members_24h} ${report.trials_blocked_24h} ${report.trial_voice_minutes_24h} ${report.paid_voice_minutes_24h} ${report.guest_voice_minutes_24h}`);
  }
  return json({ alert, reasons, report, delivery });
}
