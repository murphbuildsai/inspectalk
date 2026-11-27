import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { VoidFindingInputSchema } from "@/domain/schemas";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema, toToolResult } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_void_finding",
  title: "Remove a finding",
  description:
    "Remove (void) a finding the INSPECTOR says was recorded by mistake. The finding stays visible crossed out with the reason " +
    "and is excluded from the report. Say exactly which finding (id, room and description) will be removed and get the " +
    "inspector's spoken confirmation BEFORE calling. Returns ok:true or ok:false.",
  inputSchema: toInputSchema(VoidFindingInputSchema),
  // destructiveHint → the Napster Web SDK instructs the agent to confirm with the user before calling.
  annotations: { destructiveHint: true, idempotentHint: true },
  async execute(input) {
    return toToolResult(await inspectionService.voidFinding(input, "avery", "agent-tool"), (v) => ({
      findingId: v.finding.id,
      roomId: v.finding.roomId,
      description: v.finding.description,
      changed: v.changed,
    }));
  },
};
