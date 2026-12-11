import { z } from "zod";
import { slugify, tidyLabel, uniqueId } from "./additions";
import { InspectionTypeSchema, PropertySchema, RoomSchema, SetReportDetailsInputSchema } from "./schemas";
import type { Property } from "./types";

/**
 * Inspection templates (D-072): a named list of rooms, each with its checklist. Built-in templates live
 * here in code; members' own templates are stored in the `inspection_templates` table with the same shape.
 */
export const TemplateSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(60),
  type: InspectionTypeSchema,
  description: z.string().max(200).default(""),
  rooms: z.array(RoomSchema).min(1).max(30),
});
export type InspectionTemplate = z.infer<typeof TemplateSchema>;

export const TEMPLATE_LIMIT = 50;
export const TemplateNameSchema = z.string().trim().min(1, "Enter a template name.").max(60, "Use at most 60 characters.");
const RoomNameInputSchema = z.string().trim().min(1, "Enter a room name.").max(40, "Use at most 40 characters.");
const ItemLabelInputSchema = z.string().trim().min(1, "Enter an item label.").max(80, "Use at most 80 characters.");

/** Shared by the editor and API. Clients cannot supply ids, owners or template types. */
export const TemplateInputSchema = z.object({
  name: TemplateNameSchema,
  description: z.string().max(200, "Use at most 200 characters.").default(""),
  rooms: z.array(z.object({
    name: RoomNameInputSchema,
    items: z.array(ItemLabelInputSchema).min(1, "Add at least one item.").max(30, "Use at most 30 items per room."),
  }).strict()).min(1, "Add at least one room.").max(30, "Use at most 30 rooms."),
}).strict();
export type TemplateInput = z.infer<typeof TemplateInputSchema>;
export const TemplateFromInspectionSchema = z.object({
  name: TemplateNameSchema,
  fromCurrentInspection: z.literal(true),
}).strict();
export const CreateTemplateInputSchema = z.union([TemplateInputSchema, TemplateFromInspectionSchema]);
export const TemplateIdSchema = z.string().uuid();

/** Leave room for duplicate suffixes, including the thirtieth identically named room/item. */
export function buildTemplateRooms(rooms: TemplateInput["rooms"]): InspectionTemplate["rooms"] {
  const roomIds: string[] = [];
  return rooms.map((input) => {
    const id = uniqueId(slugify(input.name, "room", 37), roomIds);
    roomIds.push(id);
    const itemIds: string[] = [];
    return {
      id,
      name: input.name.trim(),
      checklist: input.items.map((value) => {
        const itemId = uniqueId(slugify(value, "item", 45), itemIds);
        itemIds.push(itemId);
        return { id: itemId, label: value.trim() };
      }),
    };
  });
}

export function templateInputOf(template: InspectionTemplate): TemplateInput {
  return {
    name: template.name,
    description: template.description,
    rooms: template.rooms.map((r) => ({ name: r.name, items: r.checklist.map((i) => i.label) })),
  };
}

/** What the "New inspection" form sends. */
export const NewInspectionInputSchema = z
  .object({
    templateId: z.string().min(1).max(80),
    propertyName: z.string().trim().min(1).max(80),
    addressLabel: z.string().trim().min(1).max(160),
    /** Optional report details set at creation (D-079); same rules as the setReportDetails operation. */
    details: SetReportDetailsInputSchema.optional(),
  })
  .strict();
export type NewInspectionInput = z.infer<typeof NewInspectionInputSchema>;

/** Rooms written as "Name: item, item, item" so the built-ins stay readable. */
function room(name: string, items: string[]) {
  const ids: string[] = [];
  return {
    id: slugify(name, "room"),
    name,
    checklist: items.map((label) => {
      const id = uniqueId(slugify(label, "item", 48), ids);
      ids.push(id);
      return { id, label: tidyLabel(label) };
    }),
  };
}

const UNIT_ROOMS = [
  room("Entry & hallway", ["Doors & locks", "Walls & paint", "Flooring", "Smoke detector"]),
  room("Living room", ["Walls & paint", "Flooring", "Windows & blinds", "Outlets & lighting"]),
  room("Kitchen", ["Cabinets & drawers", "Countertops", "Appliances", "Sink & faucet"]),
  room("Bedroom", ["Walls & paint", "Flooring", "Closet & doors", "Windows & blinds"]),
  room("Bathroom", ["Toilet", "Shower / tub", "Vanity & sink", "Ventilation fan"]),
];

export const BUILT_IN_TEMPLATES: readonly InspectionTemplate[] = [
  {
    id: "builtin-move-out",
    name: "Move-out inspection",
    type: "move_out",
    description: "Apartment or rental unit at the end of a tenancy: condition of each room for the deposit.",
    rooms: UNIT_ROOMS,
  },
  {
    id: "builtin-move-in",
    name: "Move-in inspection",
    type: "move_in",
    description: "Record the unit's condition before a tenant moves in, room by room.",
    rooms: UNIT_ROOMS,
  },
  {
    id: "builtin-annual",
    name: "Annual unit inspection",
    type: "annual",
    description: "Yearly check of an occupied unit, with the safety and maintenance items landlords look at.",
    rooms: [
      ...UNIT_ROOMS,
      room("Safety & systems", ["Smoke detectors", "Carbon monoxide detectors", "HVAC filter", "Water heater", "Signs of leaks", "Signs of pests"]),
    ],
  },
  {
    id: "builtin-home",
    name: "Full home inspection",
    type: "home_inspection",
    description: "Whole house, organized by system. Use Not inspected for anything you couldn't reach or see.",
    rooms: [
      room("Exterior & grounds", ["Grading & drainage", "Siding & trim", "Walkways & driveway", "Decks & porches", "Exterior doors"]),
      room("Roof", ["Roof covering", "Flashing", "Gutters & downspouts", "Chimney", "Skylights & penetrations"]),
      room("Structure & foundation", ["Foundation walls", "Floor structure", "Basement or crawlspace", "Signs of water intrusion"]),
      room("Attic & insulation", ["Attic access", "Insulation", "Ventilation", "Roof framing"]),
      room("Electrical", ["Service entrance", "Main panel", "Branch wiring", "Outlets & GFCI", "Smoke & CO detectors"]),
      room("Plumbing", ["Water supply & pressure", "Drain & waste lines", "Water heater", "Fixtures & leaks"]),
      room("Heating & cooling", ["Heating system", "Cooling system", "Ductwork & vents", "Thermostat", "Filters"]),
      room("Kitchen", ["Cabinets & counters", "Sink & faucet", "Appliances", "Outlets & GFCI"]),
      room("Bathrooms", ["Toilets", "Showers & tubs", "Sinks & vanities", "Ventilation"]),
      room("Interior", ["Walls & ceilings", "Floors", "Windows", "Interior doors", "Stairs & railings"]),
      room("Garage", ["Garage door & opener", "Fire separation door", "Floor & walls"]),
    ],
  },
].map((t) => TemplateSchema.parse(t));

export function findBuiltInTemplate(id: string): InspectionTemplate | undefined {
  return BUILT_IN_TEMPLATES.find((t) => t.id === id);
}

/** A real property for one inspection, copied from the template so later template edits don't change it. */
export function buildProperty(template: InspectionTemplate, input: Pick<NewInspectionInput, "propertyName" | "addressLabel">, id: string): Property {
  return PropertySchema.parse({
    id,
    name: input.propertyName.trim(),
    addressLabel: input.addressLabel.trim(),
    isFictional: false,
    rooms: template.rooms,
  });
}
