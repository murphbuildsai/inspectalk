import { napster } from "./_api";

/**
 * Read-only: print one session's metadata (and optionally its transcript) for debugging.
 * Usage: npm run napster:session -- <sessionId> [--transcript]
 */
const [id, ...rest] = process.argv.slice(2);
if (!id) {
  console.error("Usage: npm run napster:session -- <sessionId> [--transcript]");
  process.exit(2);
}
const { data } = await napster<Record<string, unknown>>("GET", `/public/sessions/${encodeURIComponent(id)}`);
const { conversation, ...meta } = data as { conversation?: { items?: { role: string; text: string }[] } };
console.log(JSON.stringify(meta, null, 2));
if (rest.includes("--transcript")) {
  console.log("--- transcript");
  for (const item of conversation?.items ?? []) console.log(`[${item.role}] ${item.text}`);
  const { data: calls } = await napster<{ items?: { type: string; toolCall?: Record<string, unknown>; toolCallOutput?: Record<string, unknown> }[] }>(
    "GET",
    `/public/sessions/${encodeURIComponent(id)}/items?pageSize=100&type=toolCall&type=toolCallOutput`,
  );
  console.log("--- tool calls");
  for (const it of calls.items ?? []) {
    const t = it.toolCall ?? it.toolCallOutput ?? {};
    console.log(`<${it.type}> ${String(t.toolType)} ${String(t.name)} ${String(t.status)} ${String(t.arguments ?? t.output ?? "")}`);
  }
}
