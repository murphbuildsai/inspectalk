import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { CaptionPhotoInputSchema } from "@/domain/schemas";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema, toToolResult } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_caption_photo",
  title: "Caption a photo",
  description:
    "Set the caption of a photo the inspector attached to a finding, in the inspector's words " +
    "(e.g. 'caption that photo: water stain under the sink'). Omit photoId for the finding's most recent photo. " +
    "You cannot take, add or remove photos: the inspector taps Add photo on the finding. Returns ok:true or ok:false.",
  inputSchema: toInputSchema(CaptionPhotoInputSchema),
  annotations: { idempotentHint: true },
  async execute(input) {
    return toToolResult(await inspectionService.captionPhoto(input, "avery", "agent-tool"), (v) => ({
      findingId: v.finding.id,
      photoId: v.photoId,
      caption: v.caption,
      changed: v.changed,
    }));
  },
};
