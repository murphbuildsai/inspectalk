import { redirect } from "next/navigation";
import { InspectionWorkbench, type CloudSession } from "@/components/InspectionWorkbench";
import { Landing } from "@/components/landing/Landing";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { getOrCreateCurrentInspection } from "@/server/inspections/service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!isSupabaseConfigured()) return <InspectionWorkbench cloud={null} />;

  const { supabase, user } = await getCurrentUser();
  // Signed-out visitors get the landing page (D-066); signed-in inspectors go straight to their inspection.
  if (!supabase) redirect("/login");
  if (!user) return <Landing demoEnabled={process.env.SITESCRIBE_DEMO_ENABLED === "true"} />;

  const [inspection, profile] = await Promise.all([
    getOrCreateCurrentInspection(supabase, user.id),
    supabase.from("profiles").select("display_name, is_demo").eq("id", user.id).maybeSingle<{ display_name: string | null; is_demo: boolean }>(),
  ]);

  const cloud: CloudSession = {
    inspection,
    userId: user.id,
    email: user.email ?? null,
    displayName: profile.data?.display_name ?? null,
    isDemo: Boolean(profile.data?.is_demo),
    isGuest: Boolean(user.is_anonymous),
  };
  return <InspectionWorkbench cloud={cloud} />;
}
