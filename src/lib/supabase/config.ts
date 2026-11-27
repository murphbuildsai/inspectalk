/**
 * Supabase public configuration. The URL and publishable key are public by design
 * (row-level security protects the data), so they are safe in the browser bundle.
 * When they are absent the app runs in LOCAL MODE: no auth, in-tab state, and no
 * billable sessions (the session endpoint requires an authenticated user).
 */
export type SupabasePublicConfig = { url: string; publishableKey: string };

export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey) return null;
  return { url, publishableKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}
