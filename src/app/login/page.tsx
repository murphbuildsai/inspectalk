import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AVERY_COMPANION } from "@/agent/avery";
import { BrandMark } from "@/components/TitleBlock";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

// Kept out of search (D-090). Its own canonical: a noindex page must not point search engines at the homepage,
// or the two signals can mix and the homepage's listing suffers. Signed-out visits to app-only addresses land here too.
export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: true }, alternates: { canonical: "/login" } };

/**
 * Landing + sign-in (D-051). One memorable element: Avery's idle loop with a sample exchange that
 * shows conversation turning into a recorded finding. Everything else stays quiet.
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!isSupabaseConfigured()) redirect("/");
  const { user } = await getCurrentUser();
  if (user) redirect("/");
  const { error } = await searchParams;

  return (
    <div className="drafting-grid min-h-screen">
      <main className="mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-16">
        <div className="max-w-xl">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-8 w-8" />
            <span className="font-drafted text-xl font-bold tracking-tight">Inspectalk</span>
          </div>

          <h1 className="font-drafted mt-8 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
            Inspect a property by talking it through.
          </h1>
          <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-pencil sm:text-lg">
            Walk each room and say what you see. Avery records every finding in the right room, keeps the checklist
            current and drafts the move-out report. You review it and sign off.
          </p>

          <div className="mt-8 max-w-sm">
            <LoginForm
              demoEnabled={process.env.SITESCRIBE_DEMO_ENABLED === "true"}
              linkError={typeof error === "string" ? error.replace(/[^a-z_]/gi, "").slice(0, 40) : null}
            />
          </div>

          <p className="mt-8 max-w-[52ch] text-xs text-pencil">
            Westbrook Residence is a fictional property. Don&apos;t enter real tenant or property data.
          </p>
          <footer className="mt-4 flex gap-5 text-xs text-pencil">
            <a href="/privacy" className="underline hover:text-graphite">Privacy</a>
            <a href="/terms" className="underline hover:text-graphite">Terms</a>
          </footer>
        </div>

        <figure className="relative mx-auto w-full max-w-md lg:max-w-none">
          <div className="avery-stage relative aspect-square w-full overflow-hidden rounded-xl border-2 border-graphite bg-graphite lg:aspect-[4/5]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={AVERY_COMPANION.photoUrl} alt="" aria-hidden="true" className="avery-frame absolute inset-0 h-full w-full object-cover" />
            <video
              src={AVERY_COMPANION.idleLoopUrl}
              poster={AVERY_COMPANION.photoUrl}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden="true"
              className="avery-frame absolute inset-0 h-full w-full object-cover motion-reduce:hidden"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-graphite via-graphite/70 to-transparent" />

            {/* A sample exchange: what you say becomes a recorded finding. */}
            <div className="absolute inset-x-0 bottom-0 space-y-2.5 p-5 text-sm">
              <p className="ml-auto w-fit max-w-[85%] rounded-lg rounded-br-sm bg-sheet px-3 py-2 text-graphite">
                The kitchen faucet is leaking. Moderate.
              </p>
              <p className="w-fit max-w-[85%] rounded-lg rounded-bl-sm bg-ink px-3 py-2 text-white">
                Recorded in the kitchen: faucet leaking, moderate.
              </p>
              <p className="flex items-center gap-2 text-xs text-draft">
                <span className="h-2 w-2 rounded-full bg-stamp" aria-hidden="true" />
                Finding added to the report
              </p>
            </div>
          </div>
          <figcaption className="mt-3 text-sm text-pencil">
            <span className="font-semibold text-graphite">Avery</span>, a live video assistant from Napster. She only records
            what you report.
          </figcaption>
        </figure>
      </main>
    </div>
  );
}
