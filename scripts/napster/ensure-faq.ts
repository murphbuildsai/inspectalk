import { mkdir, readFile, writeFile } from "node:fs/promises";
import { INSPECTION_GUIDE_FAQS, INSPECTION_GUIDE_NAME } from "../../src/agent/inspection-guide";
import { napster } from "./_api";

/**
 * Create OR reuse the "Inspectalk Inspection Guide" FAQ collection, sync its answers with
 * src/agent/inspection-guide.ts, and attach it to Avery. Idempotent.
 *   npm run napster:ensure-faq
 * Sync is in place (PATCH changed answers, POST missing questions) because Napster refuses
 * to delete a collection that an agent uses (FaqCollectionInUse).
 */
type Collection = { id: string; name: string; itemsCount?: number };
type Item = { id: string; question: string; answer: string };
const FAQ_PATH = ".napster/faq.json";

const agentId = JSON.parse(await readFile(".napster/agent.json", "utf8")).agentId as string;

async function fromConfig(): Promise<Collection | null> {
  try {
    const { id } = JSON.parse(await readFile(FAQ_PATH, "utf8")) as { id: string };
    const { data } = await napster<Collection>("GET", `/public/faqs/${encodeURIComponent(id)}`);
    return data;
  } catch {
    return null;
  }
}

let collection = await fromConfig();
if (!collection) {
  const { data } = await napster<unknown>("GET", "/public/faqs");
  const list = (Array.isArray(data) ? data : ((data as { items?: Collection[] }).items ?? [])) as Collection[];
  collection = list.find((c) => c.name === INSPECTION_GUIDE_NAME) ?? null;
  if (collection) console.log(`Adopting existing FAQ collection ${collection.id} (found by name).`);
}

if (!collection) {
  const { data } = await napster<Collection>("POST", "/public/faqs", {
    name: INSPECTION_GUIDE_NAME,
    faqs: INSPECTION_GUIDE_FAQS,
    tags: { app: "sitescribe" },
  });
  collection = data;
  console.log(`✓ Created FAQ collection ${collection.id} with ${collection.itemsCount ?? INSPECTION_GUIDE_FAQS.length} answers.`);
} else {
  console.log(`✓ Reusing FAQ collection ${collection.id}.`);
  const base = `/public/faqs/${encodeURIComponent(collection.id)}/items`;
  const { data } = await napster<unknown>("GET", `${base}?pageSize=50`);
  const existing = (Array.isArray(data) ? data : ((data as { items?: Item[] }).items ?? [])) as Item[];
  let updated = 0;
  let added = 0;
  for (const faq of INSPECTION_GUIDE_FAQS) {
    const match = existing.find((i) => i.question.trim() === faq.question.trim());
    if (!match) {
      await napster("POST", base, faq);
      added += 1;
    } else if (match.answer !== faq.answer) {
      // Verified live: the API requires `question` on PATCH even though the schema marks it optional.
      await napster("PATCH", `${base}/${encodeURIComponent(match.id)}`, { question: match.question, answer: faq.answer });
      updated += 1;
    }
  }
  const extra = existing.filter((i) => !INSPECTION_GUIDE_FAQS.some((f) => f.question.trim() === i.question.trim())).length;
  console.log(`✓ Synced answers: ${updated} updated, ${added} added, ${extra} extra left untouched.`);
}

await mkdir(".napster", { recursive: true });
await writeFile(FAQ_PATH, JSON.stringify({ id: collection.id, name: INSPECTION_GUIDE_NAME, items: INSPECTION_GUIDE_FAQS.length }, null, 2));

const { data: agent } = await napster<{ faqCollections?: string[] | null }>("PATCH", `/public/agents/${encodeURIComponent(agentId)}`, {
  faqCollections: [collection.id],
});
console.log(`✓ Attached to agent ${agentId}: faqCollections=${JSON.stringify(agent.faqCollections ?? [])}`);
