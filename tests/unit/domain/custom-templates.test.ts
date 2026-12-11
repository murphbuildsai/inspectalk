import { describe, expect, it } from "vitest";
import { buildProperty, buildTemplateRooms, CreateTemplateInputSchema, TemplateInputSchema, TemplateSchema } from "@/domain/templates";
import { createInspection } from "@/domain/operations";

const valid = { name: "Unit checklist", rooms: [{ name: "Bedroom", items: ["Windows"] }] };

describe("custom template request validation", () => {
  it("trims names and labels and defaults the description", () => {
    expect(TemplateInputSchema.parse({ name: " Unit ", rooms: [{ name: " Bedroom ", items: [" Window "] }] })).toEqual({ name: "Unit", description: "", rooms: [{ name: "Bedroom", items: ["Window"] }] });
  });
  it.each([
    { ...valid, name: " " }, { ...valid, name: "a".repeat(61) },
    { ...valid, description: "a".repeat(201) }, { ...valid, rooms: [] },
    { ...valid, rooms: Array.from({ length: 31 }, () => valid.rooms[0]) },
    { ...valid, rooms: [{ name: " ", items: ["Window"] }] },
    { ...valid, rooms: [{ name: "a".repeat(41), items: ["Window"] }] },
    { ...valid, rooms: [{ name: "Bedroom", items: [] }] },
    { ...valid, rooms: [{ name: "Bedroom", items: Array(31).fill("Window") }] },
    { ...valid, rooms: [{ name: "Bedroom", items: [" "] }] },
    { ...valid, rooms: [{ name: "Bedroom", items: ["a".repeat(81)] }] },
    { ...valid, owner_id: "another-user" }, { ...valid, type: "move_out" },
    { ...valid, rooms: [{ name: "Bedroom", items: ["Window"], id: "supplied" }] },
  ])("rejects invalid lengths, counts or unexpected fields: %#", (body) => {
    expect(TemplateInputSchema.safeParse(body).success).toBe(false);
    expect(CreateTemplateInputSchema.safeParse(body).success).toBe(false);
  });
  it("accepts every upper boundary", () => {
    expect(TemplateInputSchema.safeParse({ name: "a".repeat(60), description: "a".repeat(200), rooms: Array.from({ length: 30 }, () => ({ name: "r".repeat(40), items: Array(30).fill("i".repeat(80)) })) }).success).toBe(true);
  });
  it("allows inspection copies only on create, with an exact true flag and no extra fields", () => {
    const body = { name: "Copy", fromCurrentInspection: true };
    expect(CreateTemplateInputSchema.safeParse(body).success).toBe(true);
    expect(TemplateInputSchema.safeParse(body).success).toBe(false);
    for (const invalid of [{ ...body, name: " " }, { ...body, fromCurrentInspection: false }, { ...body, rooms: valid.rooms }, { ...body, description: "extra" }]) {
      expect(CreateTemplateInputSchema.safeParse(invalid).success).toBe(false);
    }
  });
});

describe("template room and item identities", () => {
  it("makes duplicate room ids unique within the template and item ids within each room", () => {
    const rooms = buildTemplateRooms([{ name: "Bedroom", items: ["Window", "Window", "Window-2"] }, { name: "Bedroom", items: ["Window"] }, { name: "Bedroom-2", items: ["Window"] }]);
    expect(rooms.map((r) => r.id)).toEqual(["bedroom", "bedroom-2", "bedroom-2-2"]);
    expect(rooms[0]!.checklist.map((i) => i.id)).toEqual(["window", "window-2", "window-2-2"]);
    expect(rooms[1]!.checklist[0]!.id).toBe("window");
  });
  it("keeps 30 long duplicate ids within the domain limits and handles non-Latin labels", () => {
    const rooms = buildTemplateRooms(Array.from({ length: 30 }, () => ({ name: "r".repeat(40), items: Array(30).fill("i".repeat(80)) })));
    expect(TemplateSchema.safeParse({ id: "test", name: "Test", type: "custom", rooms }).success).toBe(true);
    expect(new Set(rooms.map((r) => r.id)).size).toBe(30);
    expect(new Set(rooms[0]!.checklist.map((i) => i.id)).size).toBe(30);
    expect(buildTemplateRooms([{ name: "寝室", items: ["窓", "窓"] }])[0]).toMatchObject({ id: "room", name: "寝室", checklist: [{ id: "item", label: "窓" }, { id: "item-2", label: "窓" }] });
  });
  it("template edits cannot change the rooms already embedded in an inspection", () => {
    const template = TemplateSchema.parse({ id: "test", name: "Test", type: "custom", rooms: buildTemplateRooms(valid.rooms) });
    const property = buildProperty(template, { propertyName: "Fictional Maple Unit", addressLabel: "Fictional address" }, "prop-test");
    const inspection = createInspection(property, { actor: "inspector", now: "2026-12-10T12:00:00Z" }, { type: "custom", templateId: template.id, embedProperty: true });
    template.rooms[0]!.name = "Edited";
    template.rooms[0]!.checklist[0]!.label = "Changed";
    expect(inspection.property?.rooms[0]).toMatchObject({ name: "Bedroom", checklist: [{ label: "Windows" }] });
  });
});
