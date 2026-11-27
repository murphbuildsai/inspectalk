import type { Inspection, Property } from "./types";

/**
 * Rooms and checklist items added during an inspection (D-052) live in the inspection, not the
 * property. Every reader merges them over the base property with this function. It is idempotent,
 * so calling it on an already-merged property changes nothing.
 */
export function withAdditions(property: Property, inspection: Pick<Inspection, "customRooms" | "customItems">): Property {
  const rooms = inspection.customRooms ?? [];
  const items = inspection.customItems ?? [];
  if (rooms.length === 0 && items.length === 0) return property;

  const itemsFor = (roomId: string, existing: { id: string }[]) =>
    items.filter((c) => c.roomId === roomId && !existing.some((i) => i.id === c.id)).map(({ id, label }) => ({ id, label }));

  const merged = property.rooms.map((room) => {
    const extra = itemsFor(room.id, room.checklist);
    return extra.length ? { ...room, checklist: [...room.checklist, ...extra] } : room;
  });
  for (const room of rooms) {
    if (merged.some((r) => r.id === room.id)) continue;
    const checklist = itemsFor(room.id, []);
    if (checklist.length) merged.push({ id: room.id, name: room.name, checklist });
  }
  return { ...property, rooms: merged };
}

export function isAddedRoom(inspection: Pick<Inspection, "customRooms">, roomId: string): boolean {
  return (inspection.customRooms ?? []).some((r) => r.id === roomId);
}

export function isAddedItem(inspection: Pick<Inspection, "customItems">, roomId: string, itemId: string): boolean {
  return (inspection.customItems ?? []).some((c) => c.roomId === roomId && c.id === itemId);
}

/** "Closet door!" → "closet-door"; falls back when nothing usable is left. */
export function slugify(value: string, fallback: string, max = 40): string {
  const slug = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return slug || fallback;
}

/** First free id: base, base-2, base-3… */
export function uniqueId(base: string, taken: readonly string[]): string {
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base.slice(0, 44)}-${n}`;
    if (!taken.includes(candidate)) return candidate;
  }
}

/** "  closet   door " → "Closet door" (keeps the inspector's words, tidies spacing and the first letter). */
export function tidyLabel(value: string): string {
  const v = value.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  return v.charAt(0).toUpperCase() + v.slice(1);
}

export function sameLabel(a: string, b: string): boolean {
  const n = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase().replace(/[.!?]+$/, "").replace(/^the\s+/, "");
  return n(a) === n(b);
}
