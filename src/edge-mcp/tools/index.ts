import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { tool as inspectionGetState } from "./inspection-get-state";
import { tool as inspectionRecordFinding } from "./inspection-record-finding";
import { tool as inspectionSelectRoom } from "./inspection-select-room";

/**
 * The complete, auditable list of operations Avery may perform.
 * Deliberately withheld in Phase 1: editing/deleting findings, changing
 * inspection status, approving reports, and any generic navigation, script,
 * query or shell execution.
 */
export const EXPOSED_TOOLS: readonly ToolDescriptor[] = [
  inspectionSelectRoom,
  inspectionRecordFinding,
  inspectionGetState,
];

export function registerTools(signal: AbortSignal): void {
  for (const tool of EXPOSED_TOOLS) {
    document.modelContext.registerTool(tool, { signal });
  }
}
