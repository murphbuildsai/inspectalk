import "server-only";
import { createHmac } from "node:crypto";

/** Napster's documented constraint for externalClientId. */
export const EXTERNAL_CLIENT_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

export function isValidExternalClientId(value: string): boolean {
  return EXTERNAL_CLIENT_ID_PATTERN.test(value);
}

/**
 * Phase 2+: derive a stable, per-user, non-reversible memory identity from an
 * authenticated user id (e.g. a Supabase UUID). Output is 'u_' + 30 base64url
 * chars = 32 chars, matching ^[A-Za-z0-9_-]{1,32}$. Never derived from client input.
 */
export function deriveExternalClientId(authenticatedUserId: string, secret: string): string {
  if (!authenticatedUserId) throw new Error("authenticatedUserId is required");
  if (secret.length < 32) throw new Error("identity secret must be at least 32 characters");
  const digest = createHmac("sha256", secret).update(`sitescribe:memory:${authenticatedUserId}`).digest("base64url");
  return `u_${digest.slice(0, 30)}`;
}

/**
 * Phase 1: a single dedicated TEST identity, chosen on the server only.
 * The browser cannot supply or override it.
 */
export function resolvePhase1ExternalClientId(): string {
  const configured = process.env.SITESCRIBE_TEST_EXTERNAL_CLIENT_ID?.trim() || "sitescribe-test-inspector-01";
  if (!isValidExternalClientId(configured)) {
    throw new Error("SITESCRIBE_TEST_EXTERNAL_CLIENT_ID does not match ^[A-Za-z0-9_-]{1,32}$");
  }
  return configured;
}
