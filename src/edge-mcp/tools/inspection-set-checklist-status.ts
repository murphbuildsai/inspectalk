import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { SetChecklistStatusInputSchema } from "@/domain/schemas";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema, toToolResult } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_set_checklist_status",
  title: "Set checklist item status",
  description:
    "Set one checklist item in the ACTIVE room. Use 'satisfactory' when the inspector says an item is fine or has no issues " +
    "(e.g. 'the toilet is fine'), 'attention' when it needs attention, 'pending' to un-check it, " +
    "'not_inspected' with a note when the inspector couldn't inspect it (note = their reason; ask if they gave none). " +
    "Items with open findings must stay 'attention' (the call is rejected otherwise). " +
    "Call once per item; for 'the shower and vanity are both good', call it twice. Returns ok:true or ok:false.",
  inputSchema: toInputSchema(SetChecklistStatusInputSchema),
  annotations: { idempotentHint: true },
  async execute(input) {
    return toToolResult(await inspectionService.setChecklistStatus(input, "avery", "agent-tool"));
  },
};
