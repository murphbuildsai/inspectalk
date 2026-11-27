import { z } from "zod";
import type { ToolResult } from "@napster-corp/edge-mcp";
import type { OperationResult } from "@/domain/types";

/** Derive the agent-facing JSON Schema from the same Zod schema the engine validates with. */
export function toInputSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json.$schema;
  return json;
}

/**
 * Convert an engine result into the standard WebMCP result envelope.
 * Success and failure are always explicit (`"ok": true|false`) so Avery can
 * never claim an operation succeeded when it did not.
 */
export function toToolResult<T>(result: OperationResult<T>, value?: (v: T) => unknown): ToolResult {
  const payload = result.ok
    ? { ok: true, message: result.message, result: value ? value(result.value) : result.value }
    : {
        ok: false,
        error: result.code,
        message: result.message,
        instruction: "The operation FAILED. Tell the inspector it did not happen; do not claim success.",
      };
  return { content: [{ type: "text", text: JSON.stringify(payload) }] };
}
