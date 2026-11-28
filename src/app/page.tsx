import { redirect } from "next/navigation";
import { InspectionWorkbench, type CloudSession } from "@/components/InspectionWorkbench";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { getOrCreateCurrentInspection } from "@/server/inspections/service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!isSupabaseConfigured()) return <InspectionWorkbench cloud={null} />;

  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) redirect("/login");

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
