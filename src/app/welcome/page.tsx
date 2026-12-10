import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";

// Same content as the home page, so it points search engines at "/" instead of competing with it.
export const metadata: Metadata = { alternates: { canonical: "/" } };

/** The landing page at a stable address, for sharing and for previews in local mode (D-066). */
export default function WelcomePage() {
  return <Landing demoEnabled={process.env.SITESCRIBE_DEMO_ENABLED === "true"} />;
}
