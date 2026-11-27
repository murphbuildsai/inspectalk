import { writeFile, mkdir } from "node:fs/promises";
import { napster, type Paged, type StockCompanion } from "./_api";

/**
 * Browse the stock companion catalog (read-only, free) and save a local copy
 * to .napster/stock-companions.json for review. Usage:
 *   npm run napster:companions -- [search terms]
 */
const search = process.argv.slice(2).join(" ").trim();
const all: StockCompanion[] = [];
for (let pageIndex = 0; pageIndex < 10; pageIndex++) {
  const qs = new URLSearchParams({ pageIndex: String(pageIndex), pageSize: "50" });
  if (search) qs.set("search", search);
  const { data } = await napster<Paged<StockCompanion>>("GET", `/public/companions/napster-stock?${qs}`);
  all.push(...data.items);
  if (all.length >= data.filteredCount || data.items.length === 0) break;
}

await mkdir(".napster", { recursive: true });
await writeFile(".napster/stock-companions.json", JSON.stringify(all, null, 2));

console.log(`${all.length} stock companions${search ? ` matching "${search}"` : ""} (saved to .napster/stock-companions.json):`);
for (const c of all) {
  console.log(
    `- ${c.id} | ${c.firstName} ${c.lastName} | ${c.gender ?? "?"} | ${c.headline ?? ""} | tags=${JSON.stringify(c.tags ?? {})} | preview=${c.previewUrl ?? ""}`,
  );
}
