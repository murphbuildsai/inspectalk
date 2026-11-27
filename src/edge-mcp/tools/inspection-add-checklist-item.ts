import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { AddChecklistItemInputSchema } from "@/domain/schemas";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema, toToolResult } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_add_checklist_item",
  title: "Add a checklist item",
  description:
    "Add a new item to the ACTIVE room's checklist, ONLY when the inspector explicitly asks to add it " +
    "(e.g. 'add closet door to the bedroom checklist'). Never add items on your own initiative. " +
    "Check inspection_get_state first: if a similar item already exists, use it instead (the call returns ITEM_EXISTS). " +
    "The new item starts as pending. Returns ok:true with the item id, or ok:false.",
  inputSchema: toInputSchema(AddChecklistItemInputSchema),
  annotations: {},
  async execute(input) {
    return toToolResult(await inspectionService.addChecklistItem(input, "avery", "agent-tool"), (v) => ({
      roomId: v.room.id,
      roomName: v.room.name,
      itemId: v.item.id,
      label: v.item.label,
      status: "pending",
    }));
  },
};
