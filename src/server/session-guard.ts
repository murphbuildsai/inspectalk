/**
 * Spend guard for the billable session endpoint. Pure logic (clock injected) so
 * it is unit-testable; the route keeps one instance per server process.
 */

export type SessionGuardOptions = {
  /** Hard cap on sessions created by this server process. */
  maxSessionsPerProcess: number;
  /** Minimum gap between session creations (Napster allows 1 req/s on connection endpoints). */
  minIntervalMs: number;
  /** Max concurrently tracked sessions from this process (Napster org limit is 5 WebRTC). */
  maxConcurrent: number;
};

export type GuardDecision =
  | { ok: true }
  | { ok: false; code: "RATE_LIMITED" | "SESSION_CAP_REACHED" | "TOO_MANY_ACTIVE"; retryAfterSeconds?: number };

export class SessionGuard {
  private created = 0;
  private lastCreatedAt = Number.NEGATIVE_INFINITY;
  private readonly active = new Map<string, { connectionId: string; timer?: ReturnType<typeof setTimeout> }>();

  constructor(private readonly options: SessionGuardOptions) {}

  check(nowMs: number): GuardDecision {
    if (this.created >= this.options.maxSessionsPerProcess) return { ok: false, code: "SESSION_CAP_REACHED" };
    if (this.active.size >= this.options.maxConcurrent) return { ok: false, code: "TOO_MANY_ACTIVE" };
    const elapsed = nowMs - this.lastCreatedAt;
    if (elapsed < this.options.minIntervalMs) {
      return { ok: false, code: "RATE_LIMITED", retryAfterSeconds: Math.ceil((this.options.minIntervalMs - elapsed) / 1000) };
    }
    return { ok: true };
  }

  /** Reserve a slot before calling Napster, so concurrent requests cannot both pass. */
  reserve(nowMs: number): GuardDecision {
    const decision = this.check(nowMs);
    if (decision.ok) {
      this.created += 1;
      this.lastCreatedAt = nowMs;
    }
    return decision;
  }

  track(sessionRef: string, connectionId: string, timer?: ReturnType<typeof setTimeout>) {
    this.active.set(sessionRef, { connectionId, timer });
  }

  release(sessionRef: string): string | null {
    const entry = this.active.get(sessionRef);
    if (!entry) return null;
    if (entry.timer) clearTimeout(entry.timer);
    this.active.delete(sessionRef);
    return entry.connectionId;
  }

  get stats() {
    return { created: this.created, active: this.active.size, cap: this.options.maxSessionsPerProcess };
  }
}
