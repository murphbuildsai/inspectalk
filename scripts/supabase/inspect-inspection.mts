import { createClient } from "@supabase/supabase-js";

/**
 * Read-only debug: prints an inspection's added rooms/items and its last 20 audit events. Never prints secrets.
 *   node --env-file-if-exists=.env.local --import tsx scripts/supabase/inspect-inspection.mts <inspectionId | --latest N>
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const secret = process.env.SUPABASE_SECRET_KEY?.trim() ?? "";
const admin = createClient(url, secret, { auth: { persistSession: false } });

type State = {
  customRooms?: { id: string; name: string; addedBy: string }[];
  customItems?: { roomId: string; label: string; addedBy: string }[];
  auditLog: { at: string; actor: string; action: string; summary: string }[];
};

const [arg, n] = process.argv.slice(2);
const query = admin.from("inspections").select("id, state, version, status, updated_at");
const { data, error } =
  arg === "--latest" ? await query.order("updated_at", { ascending: false }).limit(Number(n ?? 3)) : await query.eq("id", arg ?? "");
if (error || !data?.length) {
  console.log("not found", error?.message ?? "");
  process.exit(1);
}
for (const row of data) {
  const s = row.state as State;
  console.log(`\n== ${row.id} | version ${row.version} | ${row.status} | updated ${row.updated_at}`);
  console.log("customRooms", JSON.stringify(s.customRooms ?? []));
  console.log("customItems", JSON.stringify(s.customItems ?? []));
  for (const e of s.auditLog.slice(-20)) console.log(`${e.at.slice(11, 19)} ${e.actor.padEnd(9)} ${e.action.padEnd(22)} ${e.summary}`);
}
