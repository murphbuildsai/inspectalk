import { PropertySchema } from "./schemas";
import type { Property } from "./types";

/**
 * Westbrook Residence — a FICTIONAL demo property. No real tenant or property
 * information is used anywhere in SiteScribe during development.
 */
export const WESTBROOK_RESIDENCE: Property = PropertySchema.parse({
  id: "prop-westbrook",
  name: "Westbrook Residence",
  addressLabel: "Fictional demo property — Unit 2B",
  isFictional: true,
  rooms: [
    {
      id: "living-room",
      name: "Living room",
      checklist: [
        { id: "walls", label: "Walls & paint" },
        { id: "flooring", label: "Flooring" },
        { id: "windows", label: "Windows & blinds" },
        { id: "outlets-lighting", label: "Outlets & lighting" },
      ],
    },
    {
      id: "kitchen",
      name: "Kitchen",
      checklist: [
        { id: "cabinets", label: "Cabinets & drawers" },
        { id: "countertops", label: "Countertops" },
        { id: "appliances", label: "Appliances" },
        { id: "sink-faucet", label: "Sink & faucet" },
      ],
    },
    {
      id: "bedroom",
      name: "Bedroom",
      checklist: [
        { id: "walls", label: "Walls & paint" },
        { id: "flooring", label: "Flooring" },
        { id: "closet", label: "Closet & doors" },
        { id: "windows", label: "Windows & blinds" },
      ],
    },
    {
      id: "bathroom",
      name: "Bathroom",
      checklist: [
        { id: "toilet", label: "Toilet" },
        { id: "shower-tub", label: "Shower / tub" },
        { id: "vanity-sink", label: "Vanity & sink" },
        { id: "ventilation", label: "Ventilation fan" },
      ],
    },
  ],
});
