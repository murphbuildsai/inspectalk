/**
 * Shared helper for local admin scripts. Reads NAPSTER_API_KEY from the
 * environment (.env.local via --env-file-if-exists). Never prints the key.
 */
export const NAPSTER_API_BASE = "https://napster-api.napster.com";

export function requireKey(): string {
  const key = process.env.NAPSTER_API_KEY?.trim();
  if (!key || key.startsWith("replace-with")) {
    console.error("NAPSTER_API_KEY is not set. Add it to .env.local (see .env.example). It is never printed.");
    process.exit(2);
  }
  return key;
}

export async function napster<T = unknown>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<{ status: number; data: T }> {
  const response = await fetch(`${NAPSTER_API_BASE}${path}`, {
    method,
    headers: { "X-Api-Key": requireKey(), "Content-Type": "application/json", Accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data: unknown = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // leave as text
  }
  if (!response.ok) {
    const code = extractCode(data);
    console.error(`Napster API ${method} ${path} failed: HTTP ${response.status}${code ? ` (${code})` : ""}`);
    if (response.status === 401) console.error("→ The API key was rejected (401 Unauthorized).");
    if (response.status === 403) console.error("→ Forbidden: key not scoped to this project, or no credits.");
    process.exit(1);
  }
  return { status: response.status, data: data as T };
}

function extractCode(data: unknown): string | null {
  if (data && typeof data === "object") {
    if (Array.isArray(data)) return extractCode(data[0]);
    const record = data as Record<string, unknown>;
    if (typeof record.code === "string") return record.code;
    if (typeof record.title === "string") return record.title;
  }
  return null;
}

export type StockCompanion = {
  id: string;
  firstName: string;
  lastName: string;
  previewUrl?: string;
  videoLoopUrl?: string | null;
  ethnicity?: string | null;
  gender?: string | null;
  headline?: string | null;
  tags?: Record<string, string> | null;
  status?: unknown;
};

export type Paged<T> = { items: T[]; totalCount: number; filteredCount: number; pageIndex: number; pageSize: number };
