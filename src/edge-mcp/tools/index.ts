import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { tool as inspectionAddChecklistItem } from "./inspection-add-checklist-item";
import { tool as inspectionAddRoom } from "./inspection-add-room";
import { tool as inspectionCaptionPhoto } from "./inspection-caption-photo";
import { tool as inspectionGetReportSummary } from "./inspection-get-report-summary";
import { tool as inspectionGetState } from "./inspection-get-state";
import { tool as inspectionMarkReadyForReview } from "./inspection-mark-ready-for-review";
import { tool as inspectionRecordFinding } from "./inspection-record-finding";
import { tool as inspectionSelectRoom } from "./inspection-select-room";
import { tool as inspectionSetChecklistStatus } from "./inspection-set-checklist-status";
import { tool as inspectionUpdateFinding } from "./inspection-update-finding";
import { tool as inspectionVoidFinding } from "./inspection-void-finding";

/**
 * The complete, auditable list of operations Avery may perform.
 * Deliberately withheld: approving the inspection or report, reopening a locked inspection,
 * hard-deleting anything, and any generic navigation, script, query or shell execution.
 */
export const EXPOSED_TOOLS: readonly ToolDescriptor[] = [
  inspectionSelectRoom,
  inspectionRecordFinding,
  inspectionSetChecklistStatus,
  inspectionUpdateFinding,
  inspectionVoidFinding,
  inspectionAddChecklistItem,
  inspectionAddRoom,
  inspectionCaptionPhoto,
  inspectionMarkReadyForReview,
  inspectionGetState,
  inspectionGetReportSummary,
];

export function registerTools(signal: AbortSignal): void {
  for (const tool of EXPOSED_TOOLS) {
    document.modelContext.registerTool(tool, { signal });
  }
}
