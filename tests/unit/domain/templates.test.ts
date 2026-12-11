import { describe, expect, it } from "vitest";
import { buildInitialSpeech } from "@/agent/avery";
import { createInspection, getProgress, setChecklistStatus, selectRoom } from "@/domain/operations";
import { propertyOf } from "@/domain/property";
import { buildReport } from "@/domain/report";
import { InspectionSchema } from "@/domain/schemas";
import { BUILT_IN_TEMPLATES, buildProperty, findBuiltInTemplate } from "@/domain/templates";
import { WESTBROOK_RESIDENCE } from "@/domain/westbrook";

const ctx = { actor: "inspector" as const, now: "2026-12-10T12:00:00.000Z" };

function homeInspection() {
  const template = findBuiltInTemplate("builtin-home")!;
  const property = buildProperty(template, { propertyName: "14 Oak Lane", addressLabel: "14 Oak Lane, Springfield" }, "prop-test");
  return { property, inspection: createInspection(property, ctx, { type: template.type, templateId: template.id, embedProperty: true }) };
}

describe("templates (D-072)", () => {
  it("every built-in template has unique room ids and unique item ids per room", () => {
    for (const t of BUILT_IN_TEMPLATES) {
      const roomIds = t.rooms.map((r) => r.id);
      expect(new Set(roomIds).size).toBe(roomIds.length);
      for (const r of t.rooms) expect(new Set(r.checklist.map((c) => c.id)).size).toBe(r.checklist.length);
    }
  });

  it("an inspection from a template carries its own real property and starts all items pending", () => {
    const { inspection } = homeInspection();
    expect(inspection.type).toBe("home_inspection");
    expect(inspection.templateId).toBe("builtin-home");
    expect(propertyOf(inspection)).toMatchObject({ name: "14 Oak Lane", isFictional: false });
    expect(inspection.rooms.length).toBe(11);
    expect(inspection.auditLog[0]!.summary).toBe("Home inspection opened for 14 Oak Lane");
    // Round-trips through the stored-state schema.
    expect(InspectionSchema.parse(JSON.parse(JSON.stringify(inspection))).property?.name).toBe("14 Oak Lane");
  });

  it("older inspections without a stored property still load as the Westbrook demo", () => {
    const legacy = createInspection(WESTBROOK_RESIDENCE, ctx);
    expect(legacy.property).toBeUndefined();
    const stored = JSON.parse(JSON.stringify(legacy));
    for (const room of stored.rooms) for (const item of room.checklist) delete item.note;
    delete stored.templateId;
    const parsed = InspectionSchema.parse(stored);
    expect(propertyOf(parsed)).toBe(WESTBROOK_RESIDENCE);
    expect(parsed.rooms[0]!.checklist[0]!.note).toBeNull();
  });

  it("not inspected needs a reason, counts as done, and shows the reason in the report", () => {
    const { property, inspection } = homeInspection();
    const selected = selectRoom(inspection, property, { roomId: "attic-insulation" }, ctx);
    expect(selected.ok).toBe(true);
    const start = selected.ok ? selected.inspection : inspection;

    const noReason = setChecklistStatus(start, property, { checklistItemId: "insulation", status: "not_inspected" }, ctx);
    expect(noReason).toMatchObject({ ok: false, code: "INVALID_INPUT" });

    const done = setChecklistStatus(start, property, { checklistItemId: "insulation", status: "not_inspected", note: "Attic viewed from the hatch only" }, ctx);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    const attic = getProgress(done.inspection, property).rooms.find((r) => r.roomId === "attic-insulation")!;
    expect(attic.resolved).toBe(1);
    const item = buildReport(done.inspection, property).rooms.find((r) => r.id === "attic-insulation")!.items.find((i) => i.label === "Insulation")!;
    expect(item).toMatchObject({ status: "not_inspected", note: "Attic viewed from the hatch only" });

    // Changing the status clears the note.
    const fine = setChecklistStatus(done.inspection, property, { checklistItemId: "insulation", status: "satisfactory" }, ctx);
    expect(fine.ok && fine.inspection.rooms.find((r) => r.roomId === "attic-insulation")!.checklist.find((c) => c.itemId === "insulation")!.note).toBeNull();
  });

  it("Avery greets with the real property, and keeps the demo greeting for Westbrook", () => {
    expect(buildInitialSpeech("Billy", { name: "14 Oak Lane", isFictional: false })).toContain("ready to inspect 14 Oak Lane");
    expect(buildInitialSpeech("Billy", { name: "Westbrook Residence", isFictional: true })).toContain("Westbrook Residence demo");
  });
});
