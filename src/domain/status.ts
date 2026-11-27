import type { Inspection } from "./types";

/** True when the engine rejects edits: ready for review (until reopened) or approved (forever). */
export function isLocked(inspection: Pick<Inspection, "status">): boolean {
  return inspection.status === "ready_for_review" || inspection.status === "approved";
}
