import "@napster-corp/edge-mcp"; // installs the WebMCP polyfill + resource extension (browser only)
import { registerResources } from "./resources";
import { registerTools } from "./tools";

type Registration = {
  controller: AbortController;
  unregisterResources: () => void;
  /** Identity of the registrar functions that produced this registration. */
  source: { registerTools: typeof registerTools; registerResources: typeof registerResources };
};

const GLOBAL_KEY = "__SITESCRIBE_EDGE_MCP__";

/**
 * Register Inspectalk's agent surface once per document.
 *
 * - React StrictMode double-mounts call this twice with the SAME registrar functions → no-op.
 * - A hot update re-evaluates ./tools or ./resources, producing NEW function identities → the
 *   stale registration is torn down and replaced, so edited tools/resources take effect without a
 *   full reload. (Before this, the old resource subscription survived HMR — live run 2.)
 */
export function ensureEdgeMcpRegistered(): void {
  if (typeof document === "undefined") return;
  const g = globalThis as typeof globalThis & { [GLOBAL_KEY]?: Registration };
  const existing = g[GLOBAL_KEY];
  if (
    existing &&
    existing.source.registerTools === registerTools &&
    existing.source.registerResources === registerResources
  ) {
    return;
  }
  if (existing) {
    existing.controller.abort(); // unregisters the old tools
    existing.unregisterResources(); // tears down the old resource subscription
  }

  const controller = new AbortController();
  registerTools(controller.signal);
  const unregisterResources = registerResources();
  g[GLOBAL_KEY] = { controller, unregisterResources, source: { registerTools, registerResources } };
}

export function isEdgeMcpRegistered(): boolean {
  return Boolean((globalThis as Record<string, unknown>)[GLOBAL_KEY]);
}
