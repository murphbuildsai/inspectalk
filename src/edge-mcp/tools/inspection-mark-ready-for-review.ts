import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { AgentSetInspectionStatusInputSchema } from "@/domain/schemas";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema, toToolResult } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_mark_ready_for_review",
  title: "Mark inspection ready for review",
  description:
    "Mark the whole inspection ready for human review when the INSPECTOR says they're finished. This LOCKS the inspection: " +
    "no more changes unless the inspector reopens it by hand. Every checklist item must be satisfactory or attention; " +
    "if items are still pending the call fails and lists them. Before calling, ASK the inspector 'Shall I mark it ready " +
    "for review? That locks it for editing.' and call only after a clear yes to that question. " +
    "This does NOT approve the report; approval is always done by a human.",
  inputSchema: toInputSchema(AgentSetInspectionStatusInputSchema),
  annotations: { destructiveHint: true, idempotentHint: true },
  async execute(input) {
    const parsed = AgentSetInspectionStatusInputSchema.safeParse(input);
    if (!parsed.success) {
      return toToolResult({ ok: false, code: "INVALID_INPUT", message: "Invalid input — status must be 'ready_for_review'." });
    }
    return toToolResult(await inspectionService.setInspectionStatus(parsed.data, "avery", "agent-tool"));
  },
};
