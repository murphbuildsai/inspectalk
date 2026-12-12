import { UseCasePage } from "@/components/landing/UseCasePage";
import { metadataForUseCase } from "@/lib/use-case-metadata";

// Use-case landing page (D-084). Content lives in src/lib/use-cases.ts.
const SLUG = "move-out-inspection-checklist";

export const metadata = metadataForUseCase(SLUG);

export default function Page() {
  return <UseCasePage slug={SLUG} demoEnabled={process.env.SITESCRIBE_DEMO_ENABLED === "true"} />;
}
