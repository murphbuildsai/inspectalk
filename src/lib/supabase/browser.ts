"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "./config";

let client: SupabaseClient | null = null;

/** Browser Supabase client (publishable key + user session cookie). Null in local mode. */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (client) return client;
  const config = getSupabasePublicConfig();
  if (!config) return null;
  client = createBrowserClient(config.url, config.publishableKey);
  return client;
}
