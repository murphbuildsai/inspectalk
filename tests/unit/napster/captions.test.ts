import { describe, expect, it } from "vitest";
import { reduceCaptions, type CaptionEntry } from "@/napster/captions";

/** Event shapes follow the Napster Server Events docs (message_received). */
const ev = (message: Record<string, unknown>) => ({ event: "message_received", data: { message } });

function run(events: ReturnType<typeof ev>[]) {
  return events.reduce<CaptionEntry[]>((acc, e) => reduceCaptions(acc, e), []);
}

describe("reduceCaptions", () => {
  it("skips the session marker and unrelated events", () => {
    expect(run([ev({ type: "session" })])).toEqual([]);
    expect(reduceCaptions([], { event: "talk_state_changed", data: {} })).toEqual([]);
  });

  it("shows the user's final transcription and [inaudible] for empty speech", () => {
    const out = run([
      ev({ type: "message", role: "user", action: "completed", item_id: "u1", content: "Let's inspect the kitchen." }),
      ev({ type: "message", role: "user", action: "completed", item_id: "u2", content: "" }),
    ]);
    expect(out).toMatchObject([
      { kind: "user", text: "Let's inspect the kitchen.", final: true },
      { kind: "user", text: "[inaudible]" },
    ]);
  });

  it("streams assistant deltas, then finalizes with completed content", () => {
    const out = run([
      ev({ type: "message", role: "assistant", action: "delta", item_id: "a1", content: "Recorded in " }),
      ev({ type: "message", role: "assistant", action: "delta", item_id: "a1", content: "the kitchen" }),
    ]);
    expect(out).toMatchObject([{ kind: "assistant", text: "Recorded in the kitchen", final: false }]);
    const done = reduceCaptions(out, ev({ type: "message", role: "assistant", action: "completed", item_id: "a1", content: "Recorded in the kitchen." }));
    expect(done).toMatchObject([{ text: "Recorded in the kitchen.", final: true }]);
  });

  it("shows tool calls and marks ok:false outputs as failed", () => {
    const failedOutput = JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ ok: false, error: "ROOM_NOT_ACTIVE" }) }] });
    const out = run([
      ev({ type: "function_call", action: "completed", call_id: "c1", tool: "inspection_record_finding", content: "{}" }),
      ev({ type: "function_call_output", action: "created", call_id: "c1", content: failedOutput }),
      ev({ type: "function_call", action: "completed", call_id: "c2", tool: "find_in_faq", content: "{}" }),
      ev({ type: "function_call_output", action: "created", call_id: "c2", content: "Severity definitions…" }),
    ]);
    expect(out).toMatchObject([
      { kind: "tool", label: "record finding", status: "failed" },
      { kind: "tool", label: "Checked the Inspectalk inspection guide", status: "ok" },
    ]);
  });

  it("caps the transcript length", () => {
    const many = Array.from({ length: 80 }, (_, i) => ev({ type: "message", role: "user", action: "completed", item_id: `u${i}`, content: `line ${i}` }));
    const out = run(many);
    expect(out).toHaveLength(60);
    expect(out.at(-1)).toMatchObject({ text: "line 79" });
  });
});
