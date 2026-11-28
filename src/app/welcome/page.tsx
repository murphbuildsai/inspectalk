import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";

export const metadata: Metadata = { title: "Inspectalk: walk the room, speak your findings" };

/** The landing page at a stable address, for sharing and for previews in local mode (D-066). */
export default function WelcomePage() {
  return <Landing demoEnabled={process.env.SITESCRIBE_DEMO_ENABLED === "true"} />;
}
