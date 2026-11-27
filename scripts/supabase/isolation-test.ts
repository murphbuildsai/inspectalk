import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * P2-5 — Row-level-security isolation test against the REAL Supabase project.
 * Creates a temporary user, proves it cannot read or modify the demo account's data,
 * then deletes the temporary user (cascade removes its rows). Prints no secrets.
 *   npm run supabase:isolation-test
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim();
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!.trim();
const secret = process.env.SUPABASE_SECRET_KEY!.trim();
const demoEmail = process.env.SITESCRIBE_DEMO_EMAIL!.trim();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

const admin = createClient(url, secret, opts);
const results: { check: string; pass: boolean; detail?: string }[] = [];
const record = (check: string, pass: boolean, detail?: string) => results.push({ check, pass, detail });

async function findUserId(email: string) {
  for (let page = 1; page <= 20; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    const hit = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit.id;
    if (data.users.length < 100) break;
  }
  return null;
}

const demoId = await findUserId(demoEmail);
if (!demoId) throw new Error("Demo user not found; run npm run supabase:seed-demo first.");
const { data: demoInsp } = await admin
  .from("inspections")
  .select("id, version, state, status")
  .eq("owner_id", demoId)
  .order("updated_at", { ascending: false })
  .limit(1)
  .maybeSingle();
if (!demoInsp) throw new Error("Demo user has no inspection yet; sign in as demo once first.");

const tempEmail = `isolation-${randomBytes(4).toString("hex")}@sitescribe.test`;
const tempPassword = randomBytes(18).toString("base64url");
const { data: created, error: createError } = await admin.auth.admin.createUser({
  email: tempEmail,
  password: tempPassword,
  email_confirm: true,
});
if (createError || !created.user) throw new Error(`createUser failed: ${createError?.message}`);
const tempId = created.user.id;
console.log(`• Created temporary user ${tempEmail}`);

try {
  const user: SupabaseClient = createClient(url, publishable, opts);
  const { error: signInError } = await user.auth.signInWithPassword({ email: tempEmail, password: tempPassword });
  if (signInError) throw new Error(`sign-in failed: ${signInError.message}`);

  // READ isolation
  const all = await user.from("inspections").select("id");
  record("cannot list other users' inspections", !all.error && (all.data ?? []).length === 0, `${all.data?.length ?? "err"} rows`);
  const one = await user.from("inspections").select("id").eq("id", demoInsp.id).maybeSingle();
  record("cannot read demo inspection by id", !one.data);
  const audit = await user.from("audit_events").select("id").eq("inspection_id", demoInsp.id);
  record("cannot read demo audit events", (audit.data ?? []).length === 0);
  const prof = await user.from("profiles").select("id").eq("id", demoId).maybeSingle();
  record("cannot read demo profile", !prof.data);
  const usage = await user.from("session_usage").select("id").eq("owner_id", demoId);
  record("cannot read demo session usage", (usage.data ?? []).length === 0);

  // WRITE isolation
  const rpc = await user.rpc("apply_inspection_change", {
    p_inspection_id: demoInsp.id,
    p_expected_version: demoInsp.version,
    p_state: { ...(demoInsp.state as object), version: demoInsp.version + 1, activeRoomId: "bathroom" },
    p_status: demoInsp.status,
    p_events: [],
  });
  record("apply_inspection_change on demo row changes nothing", !rpc.error && Array.isArray(rpc.data) && rpc.data.length === 0);
  const upd = await user.from("inspections").update({ status: "approved" }).eq("id", demoInsp.id).select("id");
  record("direct UPDATE of demo row affects 0 rows", (upd.data ?? []).length === 0);
  const del = await user.from("inspections").delete().eq("id", demoInsp.id).select("id");
  record("direct DELETE of demo row affects 0 rows", (del.data ?? []).length === 0);
  const ins = await user.from("inspections").insert({
    owner_id: demoId,
    property_id: "prop-westbrook",
    status: "not_started",
    version: 0,
    state: demoInsp.state,
  });
  record("cannot INSERT an inspection owned by someone else", Boolean(ins.error));
  const profUpd = await user.from("profiles").update({ display_name: "Hacked" }).eq("id", demoId).select("id");
  record("cannot rename demo profile", (profUpd.data ?? []).length === 0);
  const usageIns = await user.from("session_usage").insert({ owner_id: tempId });
  record("cannot write session_usage directly (quota tamper)", Boolean(usageIns.error));
  const usageDel = await user.from("session_usage").delete().eq("owner_id", tempId).select("id");
  record("cannot delete own session_usage (quota reset)", (usageDel.data ?? []).length === 0);

  // Demo row untouched (checked with admin, bypassing RLS)
  const { data: after } = await admin.from("inspections").select("version, status").eq("id", demoInsp.id).single();
  record("demo inspection unchanged after all attempts", after?.version === demoInsp.version && after?.status === demoInsp.status, `v${after?.version}`);

  // Positive controls: the temp user CAN use its own data
  const own = await user.from("inspections").insert({
    owner_id: tempId,
    property_id: "prop-westbrook",
    status: "not_started",
    version: 0,
    state: { ...(demoInsp.state as object), version: 0 },
  }).select("id");
  record("positive control: can create own inspection", !own.error && (own.data ?? []).length === 1);
  const slot = await user.rpc("reserve_session_slot", { p_daily_limit: 5, p_min_interval_seconds: 0 });
  record("positive control: can reserve own session slot", !slot.error && typeof slot.data === "number");

  // Anonymous (no session) sees nothing
  const anon = createClient(url, publishable, opts);
  const anonRead = await anon.from("inspections").select("id");
  record("anonymous client reads 0 inspections", (anonRead.data ?? []).length === 0);
  const anonRpc = await anon.rpc("reserve_session_slot", { p_daily_limit: 5, p_min_interval_seconds: 0 });
  record("anonymous client cannot reserve session slots", Boolean(anonRpc.error));
} finally {
  const { error } = await admin.auth.admin.deleteUser(tempId);
  console.log(error ? `✗ FAILED to delete temporary user ${tempEmail}: ${error.message}` : `• Deleted temporary user ${tempEmail} (cascade removed its rows)`);
  const { count } = await admin.from("inspections").select("id", { count: "exact", head: true }).eq("owner_id", tempId);
  console.log(`• Remaining rows for temporary user: ${count ?? "?"}`);
}

for (const r of results) console.log(`${r.pass ? "✓" : "✗"} ${r.check}${r.detail ? ` (${r.detail})` : ""}`);
const failed = results.filter((r) => !r.pass).length;
console.log(failed ? `\n${failed} isolation check(s) FAILED` : `\nAll ${results.length} isolation checks passed.`);
process.exit(failed ? 1 : 0);
