import { createClient } from "@supabase/supabase-js";

/**
 * Create (or reuse) the judge/demo account (D-023). Local admin script only: uses the
 * Supabase SECRET key from .env.local, which the app itself never reads. Prints no secrets.
 *   npm run supabase:seed-demo
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const secret = process.env.SUPABASE_SECRET_KEY?.trim();
const email = process.env.SITESCRIBE_DEMO_EMAIL?.trim();
const password = process.env.SITESCRIBE_DEMO_PASSWORD;

if (!url || !secret || !email || !password) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, SITESCRIBE_DEMO_EMAIL and SITESCRIBE_DEMO_PASSWORD in .env.local.");
  process.exit(2);
}
if (password.length < 12) {
  console.error("SITESCRIBE_DEMO_PASSWORD must be at least 12 characters.");
  process.exit(2);
}

const admin = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });

async function findUserId(): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error(`listUsers failed: ${error.message}`);
    const match = data.users.find((u) => u.email?.toLowerCase() === email!.toLowerCase());
    if (match) return match.id;
    if (data.users.length < 100) return null;
  }
  return null;
}

let userId = await findUserId();
if (userId) {
  const { error } = await admin.auth.admin.updateUserById(userId, { password, email_confirm: true });
  if (error) throw new Error(`updateUser failed: ${error.message}`);
  console.log(`✓ Reusing demo user ${email} (password synced from .env.local).`);
} else {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  userId = data.user.id;
  console.log(`✓ Created demo user ${email}.`);
}

const { error: profileError } = await admin
  .from("profiles")
  .upsert({ id: userId, display_name: "Demo Inspector", is_demo: true });
if (profileError) {
  console.error(`Profile upsert failed: ${profileError.message}. Did you run supabase/migrations/0001_phase2_persistence.sql?`);
  process.exit(1);
}
console.log("✓ Demo profile ready (display name: Demo Inspector).");
