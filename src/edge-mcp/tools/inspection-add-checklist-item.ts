import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { AddChecklistItemInputSchema } from "@/domain/schemas";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema, toToolResult } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_add_checklist_item",
  title: "Add a checklist item",
  description:
    "Add items to the ACTIVE room's checklist, ONLY when the inspector explicitly asks " +
    "(e.g. 'add closet door to the bedroom checklist'). Never add items on your own initiative. " +
    "Pass exactly one of: label (one item), labels (several items in one call), or copyItemsFrom (a room id, for " +
    "'give it the same items as the bedroom'). Items the room already has are skipped; if all exist the call returns " +
    "ITEM_EXISTS. In a room added during this inspection, the unused 'General condition' placeholder is replaced. " +
    "New items start as pending. Returns ok:true with the added items, or ok:false.",
  inputSchema: toInputSchema(AddChecklistItemInputSchema),
  annotations: {},
  async execute(input) {
    return toToolResult(await inspectionService.addChecklistItem(input, "avery", "agent-tool"), (v) => ({
      roomId: v.room.id,
      roomName: v.room.name,
      itemId: v.item.id,
      label: v.item.label,
      added: v.items.map((i) => ({ id: i.id, label: i.label, status: "pending" })),
      skipped: v.skipped,
      replacedPlaceholder: v.replacedPlaceholder,
    }));
  },
};
