import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { GetStateInputSchema } from "@/domain/schemas";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_get_state",
  title: "Get inspection state",
  description:
    "Read the authoritative current inspection: active room, rooms with checklist item ids and statuses, " +
    "and all recorded findings. Call before answering questions about what has been recorded, " +
    "or to look up valid checklist item ids.",
  inputSchema: toInputSchema(GetStateInputSchema),
  annotations: { readOnlyHint: true },
  async execute() {
    const snapshot = inspectionService.getSnapshot("avery", "agent-tool");
    return { content: [{ type: "text", text: JSON.stringify({ ok: true, state: snapshot }) }] };
  },
};
