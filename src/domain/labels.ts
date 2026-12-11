import type { ChecklistItemStatus, InspectionStatus, Severity } from "./types";

/**
 * Words shown to people for stored enum values (D-048). The stored values, tool arguments and Avery's
 * vocabulary don't change; only the UI wording does. Kept close to what Avery says out loud.
 */
export const CHECKLIST_LABEL: Record<ChecklistItemStatus, string> = {
  satisfactory: "Satisfactory",
  attention: "Needs attention",
  pending: "Pending",
  not_inspected: "Not inspected",
};

export const INSPECTION_STATUS_LABEL: Record<InspectionStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  ready_for_review: "Ready for review",
  approved: "Approved",
};

/** For report rows whose status arrives as a plain string. Unknown values pass through unchanged. */
export function checklistLabel(status: string): string {
  return status in CHECKLIST_LABEL ? CHECKLIST_LABEL[status as ChecklistItemStatus] : status;
}

export function severityLabel(severity: Severity): string {
  return severity.charAt(0).toUpperCase() + severity.slice(1);
}

/** Pill colours: green = satisfactory/approved, redline = attention, ink = review, neutral otherwise. */
export const CHECKLIST_PILL: Record<ChecklistItemStatus, string> = {
  satisfactory: "bg-stamp-wash text-stamp",
  attention: "bg-redline-wash text-redline",
  pending: "bg-draft-soft text-pencil",
  not_inspected: "bg-vellum text-graphite",
};

export const INSPECTION_STATUS_PILL: Record<InspectionStatus, string> = {
  not_started: "bg-draft-soft text-pencil",
  in_progress: "bg-draft-soft text-graphite",
  ready_for_review: "bg-ink-wash text-ink",
  approved: "bg-stamp-wash text-stamp",
};
