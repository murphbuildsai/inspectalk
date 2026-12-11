import type { ReactNode } from "react";
import { BrandMark } from "@/components/TitleBlock";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="landing min-h-screen bg-[#081615] text-[#e8efec]">
      <header className="border-b border-white/[0.06]">
        <nav aria-label="Main" className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
          <a href="/" className="flex items-center gap-2.5 font-drafted text-xl font-bold text-white">
            <BrandMark className="h-7 w-7" /> Inspectalk
          </a>
          <a href="/login" className="text-sm text-mint hover:underline">Sign in</a>
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        <h1 className="font-drafted text-4xl font-bold tracking-tight text-white sm:text-5xl">{title}</h1>
        <p className="mt-4 text-sm text-[#a9bcb6]">Last updated: December 11, 2026</p>
        <div className="mt-12 space-y-9 text-base leading-relaxed text-[#a9bcb6] [&_h2]:mb-3 [&_h2]:font-drafted [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_a]:text-mint [&_a]:underline [&_p+p]:mt-3">
          {children}
        </div>
      </main>
      <footer className="border-t border-white/[0.06]">
        <nav aria-label="Legal" className="mx-auto flex max-w-3xl flex-wrap gap-6 px-5 py-8 text-sm text-[#a9bcb6] sm:px-8">
          <a href="/" className="hover:text-white">Inspectalk</a>
          <a href="/privacy" className="hover:text-white">Privacy</a>
          <a href="/terms" className="hover:text-white">Terms</a>
        </nav>
      </footer>
    </div>
  );
}
