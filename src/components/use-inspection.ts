"use client";

import { useSyncExternalStore } from "react";
import type { InspectionStoreState } from "@/domain/store";
import { inspectionService } from "@/services/inspection-service";

/** Subscribe to the shared store. `serverSnapshot` is what SSR/hydration renders (from props). */
export function useInspection(serverSnapshot?: InspectionStoreState) {
  return useSyncExternalStore(
    inspectionService.subscribe,
    inspectionService.getState,
    () => serverSnapshot ?? inspectionService.getState(),
  );
}
