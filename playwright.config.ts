import { defineConfig, devices } from "@playwright/test";

// Browser tests run against a dev server with live sessions DISABLED, so no
// Napster credits can be consumed by automated tests.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Production build + start: coexists with a running `next dev` (Next 16 allows one dev server per project).
    command: "npx next build && npx next start --port 3100",
    url: "http://localhost:3100",
    reuseExistingServer: false,
    timeout: 300_000,
    // Force LOCAL MODE: no Napster key, no Supabase (empty values win over .env.local),
    // so automated tests can never spend credits or touch the real database.
    env: {
      SITESCRIBE_LIVE_SESSIONS_ENABLED: "false",
      NAPSTER_API_KEY: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
      SUPABASE_SECRET_KEY: "",
    },
  },
});
