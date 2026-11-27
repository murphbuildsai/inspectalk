import type { Metadata } from "next";
import "@touchcastllc/napster-companion-api/styles";
import "./globals.css";

export const metadata: Metadata = {
  title: "SiteScribe — Phase 1 technical test",
  description: "Conversational property inspections with Avery (Napster Omniagent).",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
