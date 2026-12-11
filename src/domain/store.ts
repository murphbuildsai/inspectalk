import { LocalBackend, type InspectionBackend, type OperationName } from "./backend";
import { createInspection, getInspectionSnapshot } from "./operations";
import { propertyOf } from "./property";
import type { Actor, Finding, Inspection, OperationResult, Property, Room } from "./types";

export type ActivityChannel = "manual-ui" | "agent-tool" | "sync";

export type ActivityEntry = {
  id: number;
  at: string;
  actor: Actor;
  channel: ActivityChannel;
  operation: OperationName | "getState" | "sync";
  args: unknown;
  ok: boolean;
  message: string;
};

export type InspectionStoreState = {
  property: Property;
  inspection: Inspection;
  activity: ActivityEntry[];
  mode: "local" | "cloud";
  /** Operations sent but not yet answered. In cloud mode the screen changes only after the server confirms. */
  saving: number;
  /** The last operation couldn't reach the server, so nothing was saved. Cleared by the next answered operation. */
  saveFailed: boolean;
};

type Listener = () => void;

const MAX_ACTIVITY = 100;

/**
 * Framework-free store shared by the React UI and the Edge MCP tools, so a manual click
 * and an agent tool call run through the identical path. Operations are executed by an
 * InspectionBackend (local engine or the server) and are serialized per store so the
 * agent and the inspector can't race each other's versions.
 */
export class InspectionStore {
  private state: InspectionStoreState;
  private readonly listeners = new Set<Listener>();
  private activitySeq = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private backend: InspectionBackend;

  constructor(
    property: Property,
    private readonly clock: () => string = () => new Date().toISOString(),
    backend?: InspectionBackend,
  ) {
    this.backend = backend ?? new LocalBackend(property, clock);
    this.state = {
      property,
      inspection: createInspection(property, { actor: "inspector", now: clock() }),
      activity: [],
      mode: this.backend.mode,
      saving: 0,
      saveFailed: false,
    };
  }

  getState = (): InspectionStoreState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Switch to a backend + starting inspection (e.g. cloud mode after sign-in). */
  connect(backend: InspectionBackend, inspection: Inspection) {
    this.backend = backend;
    // D-072: each inspection carries its own property (Westbrook for older ones).
    this.state = { ...this.state, inspection, property: propertyOf(inspection), activity: [], mode: backend.mode };
    this.emit();
  }

  selectRoom(input: unknown, actor: Actor, channel: ActivityChannel) {
    return this.run<{ room: Room; changed: boolean }>("selectRoom", input, actor, channel);
  }

  recordFinding(input: unknown, actor: Actor, channel: ActivityChannel) {
    return this.run<{ finding: Finding; duplicate: boolean }>("recordFinding", input, actor, channel);
  }

  setChecklistStatus(input: unknown, actor: Actor, channel: ActivityChannel) {
    return this.run<{ roomId: string; checklistItemId: string; status: string; changed: boolean }>(
      "setChecklistStatus",
      input,
      actor,
      channel,
    );
  }

  updateFinding(input: unknown, actor: Actor, channel: ActivityChannel) {
    return this.run<{ finding: Finding; changed: boolean }>("updateFinding", input, actor, channel);
  }

  voidFinding(input: unknown, actor: Actor, channel: ActivityChannel) {
    return this.run<{ finding: Finding; changed: boolean }>("voidFinding", input, actor, channel);
  }

  setInspectionStatus(input: unknown, actor: Actor, channel: ActivityChannel) {
    return this.run<{ status: Inspection["status"]; changed: boolean }>("setInspectionStatus", input, actor, channel);
  }

  /** Adds a checklist item to the active room (D-052). */
  addChecklistItem(input: unknown, actor: Actor, channel: ActivityChannel) {
    return this.run<{ room: Room; item: { id: string; label: string }; items: { id: string; label: string }[]; skipped: string[]; replacedPlaceholder: boolean }>("addChecklistItem", input, actor, channel);
  }

  /** Adds a room to this inspection and makes it active (D-052). */
  addRoom(input: unknown, actor: Actor, channel: ActivityChannel) {
    return this.run<{ room: Room }>("addRoom", input, actor, channel);
  }

  /** Records a photo the browser already uploaded (D-058). Inspector only: Avery can't take photos. */
  attachPhoto(input: unknown) {
    return this.run<{ finding: Finding; photo: Finding["photos"][number] }>("attachPhoto", input, "inspector", "manual-ui");
  }

  /** Inspector only. Returns the storage path so the caller can delete the file. */
  removePhoto(input: unknown) {
    return this.run<{ finding: Finding; photoId: string; path: string }>("removePhoto", input, "inspector", "manual-ui");
  }

  captionPhoto(input: unknown, actor: Actor, channel: ActivityChannel) {
    return this.run<{ finding: Finding; photoId: string; caption: string; changed: boolean }>("captionPhoto", input, actor, channel);
  }

  /** Report cover details and signers (D-079). Human-only (manual UI). No agent tool calls this. */
  setReportDetails(input: unknown) {
    return this.run<{ details: Inspection["details"]; changed: boolean; fields: string[] }>("setReportDetails", input, "inspector", "manual-ui");
  }

  /** Move-in comparison (D-080). Input `{ baselineInspectionId }`: the server builds the snapshot. Human-only. */
  setBaseline(input: { baselineInspectionId: string | null }) {
    return this.run<{ linked: boolean; changed: boolean }>("setBaseline", input, "inspector", "manual-ui");
  }

  /** Human-only (manual UI). No agent tool calls this. */
  approveInspection(input: unknown) {
    return this.run<{ approvedBy: string; approvedAt: string }>("approveInspection", input, "inspector", "manual-ui");
  }

  /**
   * Adopt a newer inspection from elsewhere (another device via realtime, or a reload).
   * Ignored unless it is strictly newer than what we hold.
   */
  replaceInspection(inspection: Inspection, note = "Updated from another device") {
    const current = this.state.inspection;
    if (inspection.id === current.id && inspection.version <= current.version) return false;
    this.state = { ...this.state, inspection, property: propertyOf(inspection) };
    this.log({ operation: "sync", args: { version: inspection.version }, actor: "inspector", channel: "sync", ok: true, message: note });
    return true;
  }

  /** Read-only snapshot for the agent. Logged so the activity panel shows every tool call. */
  getSnapshot(actor: Actor, channel: ActivityChannel) {
    const snapshot = getInspectionSnapshot(this.state.inspection, this.state.property);
    this.log({ operation: "getState", args: {}, actor, channel, ok: true, message: "Inspection state read." });
    return snapshot;
  }

  /** Snapshot without logging — used by the live resource (which is pushed, not called). */
  peekSnapshot() {
    return getInspectionSnapshot(this.state.inspection, this.state.property);
  }

  /** Test/demo helper: restore a fresh local inspection. */
  reset() {
    this.backend = new LocalBackend(this.state.property, this.clock);
    this.state = {
      property: this.state.property,
      inspection: createInspection(this.state.property, { actor: "inspector", now: this.clock() }),
      activity: [],
      mode: "local",
      saving: 0,
      saveFailed: false,
    };
    this.emit();
  }

  private run<T>(op: OperationName, input: unknown, actor: Actor, channel: ActivityChannel): Promise<OperationResult<T>> {
    this.setSaving(1);
    const task = this.queue.then(() => this.execute<T>(op, input, actor, channel)).finally(() => this.setSaving(-1));
    this.queue = task.catch(() => undefined);
    return task;
  }

  private async execute<T>(op: OperationName, input: unknown, actor: Actor, channel: ActivityChannel): Promise<OperationResult<T>> {
    let result: OperationResult<T> | null = null;
    for (let attempt = 0; attempt < 2 && !result; attempt++) {
      const current = this.state.inspection;
      let response;
      try {
        response = await this.backend.apply(current, { op, input, actor, expectedVersion: current.version });
      } catch {
        response = { kind: "error" as const, code: "UNAVAILABLE", message: "The inspection server could not be reached." };
      }
      if (response.kind === "conflict") {
        // Someone else changed it first: adopt their version, then re-run once against it.
        this.replaceInspection(response.current, "Refreshed after a concurrent change");
        continue;
      }
      result =
        response.kind === "error"
          ? { ok: false, code: "UNAVAILABLE", message: `${response.message} Nothing was saved.` }
          : (response.result as OperationResult<T>);
    }
    result ??= { ok: false, code: "CONFLICT", message: "The inspection kept changing; nothing was saved. Try again." };

    if (result.ok) this.state = { ...this.state, inspection: result.inspection };
    this.state = { ...this.state, saveFailed: !result.ok && result.code === "UNAVAILABLE" };
    this.log({ operation: op, args: input, actor, channel, ok: result.ok, message: result.message });
    return result;
  }

  private setSaving(delta: number) {
    this.state = { ...this.state, saving: Math.max(0, this.state.saving + delta) };
    this.emit();
  }

  private log(entry: Omit<ActivityEntry, "id" | "at">) {
    this.activitySeq += 1;
    const activity = [{ ...entry, id: this.activitySeq, at: this.clock() }, ...this.state.activity].slice(0, MAX_ACTIVITY);
    this.state = { ...this.state, activity };
    this.emit();
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }
}
