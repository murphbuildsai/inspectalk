/**
 * Live captions from Napster Web SDK `message_received` events (Server Events docs).
 * Pure reducer so it is unit-testable without the SDK.
 */

export type CaptionEntry =
  | { key: string; kind: "user" | "assistant"; text: string; final: boolean }
  | { key: string; kind: "tool"; tool: string; label: string; status: "running" | "ok" | "failed" };

const BUILT_IN_TOOL_LABELS: Record<string, string> = {
  find_in_faq: "Checked the Inspectalk inspection guide",
  find_in_knowledge: "Searched the knowledge base",
  find_in_memory: "Recalled an earlier conversation",
  web_search: "Searched the web",
};

export const MAX_CAPTIONS = 60;

type Msg = {
  type?: string;
  role?: string;
  action?: string;
  item_id?: string;
  call_id?: string;
  tool?: string;
  content?: string;
};

export function captionLabel(tool: string): string {
  return BUILT_IN_TOOL_LABELS[tool] ?? tool.replace(/^inspection_/, "").replaceAll("_", " ");
}

export function reduceCaptions(entries: CaptionEntry[], event: { event?: string; data?: unknown }): CaptionEntry[] {
  if (event.event !== "message_received") return entries;
  const m = ((event.data as { message?: Msg } | undefined)?.message ?? {}) as Msg;
  if (!m || m.type === "session") return entries;

  if (m.type === "function_call" && m.action === "completed" && m.tool) {
    const key = `call:${m.call_id ?? m.item_id ?? entries.length}`;
    if (entries.some((e) => e.key === key)) return entries;
    return trim([...entries, { key, kind: "tool", tool: m.tool, label: captionLabel(m.tool), status: "running" }]);
  }
  if (m.type === "function_call_output" && m.call_id) {
    const key = `call:${m.call_id}`;
    let status: "ok" | "failed" = "ok";
    try {
      // Our tools return {content:[{text: '{"ok":...}'}]}; built-ins return arbitrary text.
      const outer = JSON.parse(m.content ?? "null") as { content?: { text?: string }[] } | null;
      const inner = outer?.content?.[0]?.text ? (JSON.parse(outer.content[0].text) as { ok?: boolean }) : null;
      if (inner && inner.ok === false) status = "failed";
    } catch {
      // non-JSON output: treat as completed
    }
    return entries.map((e) => (e.key === key && e.kind === "tool" ? { ...e, status } : e));
  }

  if ((m.type === "message" || m.type === undefined) && (m.role === "user" || m.role === "assistant") && m.item_id) {
    const key = `${m.role}:${m.item_id}`;
    const existing = entries.find((e) => e.key === key);
    if (m.role === "user" && m.action === "completed") {
      const text = m.content?.trim() || "[inaudible]";
      return existing
        ? entries.map((e) => (e.key === key ? { ...e, text, final: true } : e))
        : trim([...entries, { key, kind: "user", text, final: true }]);
    }
    if (m.role === "assistant" && m.action === "delta" && m.content) {
      return existing && existing.kind !== "tool"
        ? entries.map((e) => (e.key === key && e.kind !== "tool" ? { ...e, text: e.text + m.content } : e))
        : trim([...entries, { key, kind: "assistant", text: m.content, final: false }]);
    }
    if (m.role === "assistant" && m.action === "completed") {
      const text = m.content ?? (existing && existing.kind !== "tool" ? existing.text : "");
      if (!text) return entries;
      return existing
        ? entries.map((e) => (e.key === key ? { ...e, text, final: true } : e))
        : trim([...entries, { key, kind: "assistant", text, final: true }]);
    }
  }
  return entries;
}

function trim(entries: CaptionEntry[]) {
  return entries.length > MAX_CAPTIONS ? entries.slice(entries.length - MAX_CAPTIONS) : entries;
}
