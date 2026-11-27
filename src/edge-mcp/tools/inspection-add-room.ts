import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { AddRoomInputSchema } from "@/domain/schemas";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema, toToolResult } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_add_room",
  title: "Add a room",
  description:
    "Add a room this inspection's checklist doesn't have (e.g. 'add a laundry room'), ONLY when the inspector explicitly asks. " +
    "Pass the checklist items they named; if they named none, omit items and the room gets one 'General condition' item. " +
    "If they want the same items as another room ('a second bedroom like the first'), pass copyItemsFrom with that room's id " +
    "(items and copyItemsFrom can be combined). " +
    "The new room becomes the active room. If the room already exists the call returns ROOM_EXISTS: select it instead. " +
    "Returns ok:true with the room id and its items, or ok:false.",
  inputSchema: toInputSchema(AddRoomInputSchema),
  annotations: {},
  async execute(input) {
    return toToolResult(await inspectionService.addRoom(input, "avery", "agent-tool"), (v) => ({
      roomId: v.room.id,
      roomName: v.room.name,
      items: v.room.checklist.map((i) => ({ id: i.id, label: i.label, status: "pending" })),
      activeRoom: v.room.id,
    }));
  },
};
