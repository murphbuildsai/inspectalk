import { InspectionStore } from "@/domain/store";
import { WESTBROOK_RESIDENCE } from "@/domain/westbrook";

/**
 * The single client-side inspection store for Phase 1 (local, in-memory state).
 * Phase 2 replaces the backing state with Supabase persistence; the operation
 * functions and every caller stay unchanged.
 */
export const inspectionService = new InspectionStore(WESTBROOK_RESIDENCE);
