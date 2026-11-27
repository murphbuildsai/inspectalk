"use client";

import { AVERY_COMPANION } from "@/agent/avery";
import { ensureEdgeMcpRegistered } from "@/edge-mcp";
import { AveryController } from "./avery-session";

/**
 * One controller per document. The SDK itself only allows a single widget;
 * this singleton keeps React StrictMode double-mounts from racing two inits.
 */
/**
 * Bump when AveryController's state shape changes: a singleton created by older code
 * (kept alive across HMR, or in the dev server process during SSR) is then replaced
 * instead of serving a stale shape (Phase 4: missing `captions` crashed the render).
 */
const CONTROLLER_VERSION = 3;
const g = globalThis as typeof globalThis & {
  __SITESCRIBE_AVERY__?: { version: number; controller: AveryController };
};

export function getAveryController(): AveryController {
  const existing = g.__SITESCRIBE_AVERY__;
  if (existing?.version === CONTROLLER_VERSION) return existing.controller;
  const controller = new AveryController({
    loadSdk: () => import("@touchcastllc/napster-companion-api"),
    beforeInit: ensureEdgeMcpRegistered,
    photoUrl: AVERY_COMPANION.photoUrl,
  });
  g.__SITESCRIBE_AVERY__ = { version: CONTROLLER_VERSION, controller };
  return controller;
}
