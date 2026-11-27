import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { RecordFindingInputSchema } from "@/domain/schemas";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema, toToolResult } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_record_finding",
  title: "Record inspection finding",
  description:
    "Record one structured finding that the INSPECTOR reported (never an observation of your own). " +
    "Use when the inspector describes damage or a condition, e.g. 'Record a scratched cabinet door as minor damage'. " +
    "Severity must be stated or confirmed by the inspector; if it is missing, ask before calling. " +
    "Findings are recorded ONLY in the active room. If the inspector names a different room, call " +
    "inspection_select_room first; if the item doesn't belong in the named room, ask which room they mean before calling. " +
    "Repeating an identical call within a minute does not create a duplicate. " +
    "Returns ok:true with the saved finding id and room, or ok:false with an error you must report.",
  inputSchema: toInputSchema(RecordFindingInputSchema),
  annotations: {}, // reversible write: announce, then run
  async execute(input) {
    const result = await inspectionService.recordFinding(input, "avery", "agent-tool");
    return toToolResult(result, (v) => ({
      findingId: v.finding.id,
      roomId: v.finding.roomId,
      severity: v.finding.severity,
      description: v.finding.description,
      duplicateIgnored: v.duplicate,
    }));
  },
};
