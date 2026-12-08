import type { Metadata } from "next";
import { SiteNav } from "@/components/SiteNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Responsible AI benchmark",
  description: "Bias, safety, and sycophancy scores for BBQ, BBG, Safety (WildGuardTest), and Pushback.",
  // Not for search engines: the pages show evaluation prompts and model replies (see next.config.ts).
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-canvas font-sans antialiased">
        <SiteNav />
        {children}
      </body>
    </html>
  );
}
