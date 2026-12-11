import type { Inspection, Property } from "./types";
import { WESTBROOK_RESIDENCE } from "./westbrook";

/**
 * The property an inspection is about (D-072). Inspections created from a template carry their own
 * property and rooms; inspections made before templates (and the guest demo) use Westbrook.
 */
export function propertyOf(inspection: Pick<Inspection, "property">): Property {
  return inspection.property ?? WESTBROOK_RESIDENCE;
}
