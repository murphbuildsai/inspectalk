import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!isSupabaseConfigured()) redirect("/");
  const { user } = await getCurrentUser();
  if (user) redirect("/");
  const { error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <h1 className="text-3xl font-semibold tracking-tight">SiteScribe</h1>
      <p className="mb-6 text-sm text-gray-600">Conversational property inspections with Avery.</p>
      <LoginForm
        demoEnabled={process.env.SITESCRIBE_DEMO_ENABLED === "true"}
        linkError={typeof error === "string" ? error.replace(/[^a-z_]/gi, "").slice(0, 40) : null}
      />
      <p className="mt-6 text-xs text-gray-500">
        Development build. Westbrook Residence is fictional. Don&apos;t enter real tenant or property data.
      </p>
    </main>
  );
}
