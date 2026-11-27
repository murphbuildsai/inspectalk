import { registerResource } from "@napster-corp/edge-mcp";
import { inspectionService } from "@/services/inspection-service";

/**
 * state://inspection passes the resource gate: the inspector changes the
 * active room and findings by hand (manual controls), and Avery must see those
 * out-of-band changes without being asked.
 */
export function registerResources(): () => void {
  return registerResource({
    uri: "state://inspection",
    name: "inspection",
    description:
      "Authoritative live inspection state: active room, checklist statuses, and recorded findings. " +
      "Updated whenever the inspector or Avery changes it.",
    mimeType: "application/json",
    get: () => inspectionService.peekSnapshot(),
    // Push ONLY out-of-band changes (the inspector using manual controls). Avery's own
    // tool calls already return their result; echoing them as a resource update arrived
    // mid-turn and caused duplicate spoken confirmations (live test run 1). A later
    // manual push still carries the full, current state, including Avery's changes.
    subscribe: (onChange) => {
      let last = inspectionService.getState().inspection;
      return inspectionService.subscribe(() => {
        const { inspection: current, activity } = inspectionService.getState();
        if (current === last) return;
        last = current;
        // Out-of-band = manual UI or another device (realtime sync). Never Avery's own calls.
        if (activity[0] && activity[0].channel !== "agent-tool") onChange();
      });
    },
  });
}
