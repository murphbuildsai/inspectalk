"use client";

import { useSyncExternalStore } from "react";
import { inspectionService } from "@/services/inspection-service";

export function useInspection() {
  return useSyncExternalStore(inspectionService.subscribe, inspectionService.getState, inspectionService.getState);
}
