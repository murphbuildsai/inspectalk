import { FOOTER_LINKS } from "@/lib/site-pages";

/** The footer links every public page shares (D-088): Pricing, FAQ, About, Contact, Privacy and Terms. */
export function SiteFooterLinks({ className = "hover:text-white" }: { className?: string }) {
  return (
    <>
      {FOOTER_LINKS.map((l) => (
        <a key={l.href} href={l.href} className={className}>{l.label}</a>
      ))}
    </>
  );
}
