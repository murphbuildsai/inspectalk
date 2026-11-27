"use client";

import {
  ApplyResponseSchema,
  type ApplyRequest,
  type ApplyResponse,
  type InspectionBackend,
} from "@/domain/backend";
import type { Inspection } from "@/domain/types";
import { CLIENT_HEADER } from "@/napster/avery-session";

/** Cloud-mode backend: the server runs the engine and persists (source of truth). */
export class HttpBackend implements InspectionBackend {
  readonly mode = "cloud" as const;

  async apply(current: Inspection, request: ApplyRequest): Promise<ApplyResponse> {
    const res = await fetch(`/api/inspections/${encodeURIComponent(current.id)}/operations`, {
      method: "POST",
      headers: { ...CLIENT_HEADER, "Content-Type": "application/json" },
      body: JSON.stringify(request),
      cache: "no-store",
    });
    if (res.status === 401) return { kind: "error", code: "AUTH_REQUIRED", message: "You're signed out. Sign in again." };
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      return { kind: "error", code: `HTTP_${res.status}`, message: "Unexpected server response." };
    }
    const parsed = ApplyResponseSchema.safeParse(body);
    return parsed.success ? parsed.data : { kind: "error", code: `HTTP_${res.status}`, message: "Unexpected server response." };
  }
}
