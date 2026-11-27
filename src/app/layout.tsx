import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "@touchcastllc/napster-companion-api/styles";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SiteScribe: inspect by conversation",
  description: "Conversational property inspections with Avery, a Napster Omniagent.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
