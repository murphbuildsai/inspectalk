import "server-only";
import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Trial abuse protection, network part (D-075). The database allows at most 3 new trials per network per day.
 * We never store or send the raw IP: only an HMAC of the network, keyed with SITESCRIBE_IDENTITY_SECRET.
 * IPv6 is cut to its /64 so one home or phone can't dodge the limit by rotating addresses.
 */
export function clientNetwork(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || headers.get("x-real-ip")?.trim() || "";
  if (!ip) return null;
  if (ip.includes(":")) {
    const groups = ip.toLowerCase().replace(/^\[|\]$/g, "").split(":");
    if (groups.length < 3) return null;
    return groups.slice(0, 4).join(":");
  }
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) ? ip : null;
}

export function networkHash(network: string, secret: string): string {
  return createHmac("sha256", secret).update(`trial-network:${network}`).digest("hex");
}

export type TrialNetworkResult = "ok" | "limited" | "skipped";

/** Best effort: sign-in must never fail because of this check. */
export async function registerTrialNetwork(
  supabase: SupabaseClient,
  headers: Headers,
  secret = process.env.SITESCRIBE_IDENTITY_SECRET ?? "",
): Promise<TrialNetworkResult> {
  const network = clientNetwork(headers);
  if (!network || secret.length < 32) return "skipped";
  try {
    const { data, error } = await supabase.rpc("register_trial_network", { p_network_hash: networkHash(network, secret) });
    if (error) return "skipped";
    return data === "ok" || data === "limited" ? data : "skipped";
  } catch {
    return "skipped";
  }
}
