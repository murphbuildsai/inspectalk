import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { UpdateFindingInputSchema } from "@/domain/schemas";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema, toToolResult } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_update_finding",
  title: "Correct a finding",
  description:
    "Correct an existing finding's description, severity, or checklist item when the INSPECTOR asks (e.g. 'make that minor, not moderate'). " +
    "Use the finding id from inspection_get_state or a previous tool result; if more than one finding could be meant, ask which. " +
    "Never change a finding on your own initiative. Returns ok:true with the updated finding, or ok:false.",
  inputSchema: toInputSchema(UpdateFindingInputSchema),
  annotations: {}, // reversible: the before/after is kept in the audit trail
  async execute(input) {
    return toToolResult(await inspectionService.updateFinding(input, "avery", "agent-tool"), (v) => ({
      findingId: v.finding.id,
      roomId: v.finding.roomId,
      description: v.finding.description,
      severity: v.finding.severity,
      checklistItemId: v.finding.checklistItemId,
      changed: v.changed,
    }));
  },
};
