import { createClient } from "@supabase/supabase-js";

/**
 * Read-only readiness check for Phase 2 setup. Prints booleans only, never secret values.
 *   npm run supabase:check
 */
const env = (name: string) => process.env[name]?.trim() ?? "";
const url = env("NEXT_PUBLIC_SUPABASE_URL");
const publishable = env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
const secret = env("SUPABASE_SECRET_KEY");

const report: Record<string, boolean | string> = {
  NEXT_PUBLIC_SUPABASE_URL: Boolean(url),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: Boolean(publishable),
  publishableKeyLooksPublic: publishable ? !publishable.startsWith("sb_secret_") : "n/a",
  SUPABASE_SECRET_KEY: Boolean(secret),
  SITESCRIBE_IDENTITY_SECRET_ok: env("SITESCRIBE_IDENTITY_SECRET").length >= 32,
  SITESCRIBE_DEMO_PASSWORD_ok: env("SITESCRIBE_DEMO_PASSWORD").length >= 12,
};

if (url && secret) {
  const admin = createClient(url, secret, { auth: { persistSession: false } });
  for (const table of ["profiles", "properties", "inspections", "audit_events", "session_usage"]) {
    const { error } = await admin.from(table).select("*", { count: "exact", head: true });
    report[`table:${table}`] = !error;
  }
  const { data } = await admin.from("properties").select("id").eq("id", "prop-westbrook").maybeSingle();
  report["seed:westbrook"] = Boolean(data);
}

for (const [k, v] of Object.entries(report)) console.log(`${v === true ? "✓" : v === false ? "✗" : "•"} ${k}: ${v}`);
if (Object.values(report).includes(false)) process.exit(1);
