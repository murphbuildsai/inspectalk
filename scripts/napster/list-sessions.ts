import { napster } from "./_api";

/**
 * Read-only spend reconciliation: list recent sessions (GET /public/sessions) with the
 * documented `cost` (USD, finalized on close) and duration (closedAt - startedAt).
 *   npm run napster:sessions
 */
type SessionItem = {
  id: string;
  status?: string;
  closeReason?: string;
  externalClientId?: string | null;
  cost?: number | null;
  createdAt?: number;
  startedAt?: number | null;
  closedAt?: number | null;
};

const { data } = await napster<{ items?: SessionItem[] }>("GET", "/public/sessions?pageSize=50");
const items = data.items ?? [];

let totalCost = 0;
let totalSeconds = 0;
let pendingCost = 0;
for (const s of items) {
  const seconds = s.startedAt && s.closedAt ? s.closedAt - s.startedAt : 0;
  totalSeconds += seconds;
  if (typeof s.cost === "number") totalCost += s.cost;
  else pendingCost += 1;
  const created = s.createdAt ? new Date(s.createdAt * 1000).toISOString() : "?";
  console.log(
    `- ${s.id} | ${s.status ?? "?"} | ${seconds}s | cost=${typeof s.cost === "number" ? `$${s.cost.toFixed(4)}` : "pending"} | close=${s.closeReason ?? ""} | client=${s.externalClientId ?? ""} | created=${created}`,
  );
}
console.log(`\n${items.length} sessions, ${(totalSeconds / 60).toFixed(1)} min, ACTUAL billed cost $${totalCost.toFixed(4)}`);
if (pendingCost) console.log(`(${pendingCost} session(s) still open — cost not finalized yet)`);
