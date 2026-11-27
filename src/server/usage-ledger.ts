import "server-only";
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

/**
 * Local, gitignored ledger of sessions this dev server created/ended, used to
 * reconcile spend against GET /public/sessions. Contains no secrets or tokens.
 */
const LEDGER_PATH = path.join(process.cwd(), ".napster", "usage-log.jsonl");

export async function recordUsageEvent(event: {
  event: "session_created" | "session_end_requested" | "session_auto_ended" | "session_end_failed";
  connectionId: string;
  detail?: string;
}): Promise<void> {
  try {
    await mkdir(path.dirname(LEDGER_PATH), { recursive: true });
    await appendFile(LEDGER_PATH, `${JSON.stringify({ at: new Date().toISOString(), ...event })}\n`, "utf8");
  } catch {
    // Ledger is best-effort; never fail a request because of it.
  }
}
