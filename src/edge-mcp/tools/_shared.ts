import { z } from "zod";
import type { ToolResult } from "@napster-corp/edge-mcp";
import type { OperationResult } from "@/domain/types";

/** Derive the agent-facing JSON Schema from the same Zod schema the engine validates with. */
export function toInputSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json.$schema;
  return json;
}

/** Added to a successful result that changed nothing, so a duplicate call is not announced again. */
export const NO_CHANGE_INSTRUCTION =
  "Nothing changed: this was already done, most likely by your previous call. Don't announce it again or repeat your last " +
  "question. If you've already replied to this, say nothing more about it and wait for the inspector.";

/**
 * Convert an engine result into the standard WebMCP result envelope.
 * Success and failure are always explicit (`"ok": true|false`) so Avery can
 * never claim an operation succeeded when it did not.
 */
export function toToolResult<T>(result: OperationResult<T>, value?: (v: T) => unknown): ToolResult {
  const unchanged = result.ok && (result.value as { changed?: unknown } | null)?.changed === false;
  const payload = result.ok
    ? {
        ok: true,
        message: result.message,
        result: value ? value(result.value) : result.value,
        // Duplicate calls (often a second reply to the same words) shouldn't be announced again.
        ...(unchanged ? { instruction: NO_CHANGE_INSTRUCTION } : {}),
      }
    : {
        ok: false,
        error: result.code,
        message: result.message,
        instruction: "The operation FAILED. Tell the inspector it did not happen; do not claim success.",
      };
  return { content: [{ type: "text", text: JSON.stringify(payload) }] };
}
