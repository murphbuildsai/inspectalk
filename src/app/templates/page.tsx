import { redirect } from "next/navigation";
import { TemplatesManager } from "@/components/TemplatesManager";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { listTemplates } from "@/server/inspections/service";

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  if (!isSupabaseConfigured()) redirect("/");
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user || user.is_anonymous) redirect("/");
  const { data: profile, error } = await supabase.from("profiles").select("is_demo").eq("id", user.id).maybeSingle();
  if (error || !profile || profile.is_demo !== false) redirect("/");
  return <TemplatesManager initialTemplates={await listTemplates(supabase)} />;
}
