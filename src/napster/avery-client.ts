"use client";

import { ensureEdgeMcpRegistered } from "@/edge-mcp";
import { AveryController } from "./avery-session";

/**
 * One controller per document. The SDK itself only allows a single widget;
 * this singleton keeps React StrictMode double-mounts from racing two inits.
 */
const g = globalThis as typeof globalThis & { __SITESCRIBE_AVERY__?: AveryController };

export function getAveryController(): AveryController {
  g.__SITESCRIBE_AVERY__ ??= new AveryController({
    loadSdk: () => import("@touchcastllc/napster-companion-api"),
    beforeInit: ensureEdgeMcpRegistered,
  });
  return g.__SITESCRIBE_AVERY__;
}
