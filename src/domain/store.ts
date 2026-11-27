import {
  createInspection,
  getInspectionSnapshot,
  recordFinding,
  selectRoom,
} from "./operations";
import type { Actor, Inspection, OperationResult, Property } from "./types";

export type ActivityChannel = "manual-ui" | "agent-tool";

export type ActivityEntry = {
  id: number;
  at: string;
  actor: Actor;
  channel: ActivityChannel;
  operation: "selectRoom" | "recordFinding" | "getState";
  args: unknown;
  ok: boolean;
  message: string;
};

export type InspectionStoreState = {
  property: Property;
  inspection: Inspection;
  activity: ActivityEntry[];
};

type Listener = () => void;

const MAX_ACTIVITY = 100;

/**
 * Framework-free store wrapping the pure operations. One instance is shared by
 * the React UI (via useSyncExternalStore) and the Edge MCP tools, so a manual
 * click and an agent tool call run through the identical function.
 */
export class InspectionStore {
  private state: InspectionStoreState;
  private readonly listeners = new Set<Listener>();
  private activitySeq = 0;

  constructor(
    property: Property,
    private readonly clock: () => string = () => new Date().toISOString(),
  ) {
    this.state = {
      property,
      inspection: createInspection(property, { actor: "inspector", now: clock() }),
      activity: [],
    };
  }

  getState = (): InspectionStoreState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  selectRoom(input: unknown, actor: Actor, channel: ActivityChannel) {
    const result = selectRoom(this.state.inspection, this.state.property, input, {
      actor,
      now: this.clock(),
    });
    this.commit("selectRoom", input, actor, channel, result);
    return result;
  }

  recordFinding(input: unknown, actor: Actor, channel: ActivityChannel) {
    const result = recordFinding(this.state.inspection, this.state.property, input, {
      actor,
      now: this.clock(),
    });
    this.commit("recordFinding", input, actor, channel, result);
    return result;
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

  /** Test/demo helper: restore a fresh inspection. */
  reset() {
    this.state = {
      property: this.state.property,
      inspection: createInspection(this.state.property, { actor: "inspector", now: this.clock() }),
      activity: [],
    };
    this.emit();
  }

  private commit<T>(
    operation: ActivityEntry["operation"],
    args: unknown,
    actor: Actor,
    channel: ActivityChannel,
    result: OperationResult<T>,
  ) {
    const inspection = result.ok ? result.inspection : this.state.inspection;
    this.state = { ...this.state, inspection };
    this.log({ operation, args, actor, channel, ok: result.ok, message: result.message });
  }

  private log(entry: Omit<ActivityEntry, "id" | "at">) {
    this.activitySeq += 1;
    const activity = [{ ...entry, id: this.activitySeq, at: this.clock() }, ...this.state.activity].slice(
      0,
      MAX_ACTIVITY,
    );
    this.state = { ...this.state, activity };
    this.emit();
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }
}
