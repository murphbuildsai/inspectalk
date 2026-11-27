import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { SelectRoomInputSchema } from "@/domain/schemas";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema, toToolResult } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_select_room",
  title: "Select inspection room",
  description:
    "Make a room the active room in the inspection interface (this navigates the UI to that room). " +
    "Call when the inspector says they are moving to or want to inspect a room, e.g. 'Let's inspect the kitchen'. " +
    "Returns ok:true with the room, or ok:false with an error.",
  inputSchema: toInputSchema(SelectRoomInputSchema),
  annotations: { idempotentHint: true }, // reversible write; selecting the same room twice is a no-op
  async execute(input) {
    const result = await inspectionService.selectRoom(input, "avery", "agent-tool");
    return toToolResult(result, (v) => ({ roomId: v.room.id, roomName: v.room.name, changed: v.changed }));
  },
};
