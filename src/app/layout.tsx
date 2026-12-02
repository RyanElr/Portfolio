// app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Sora, Geist_Mono } from "next/font/google";
import "./globals.css";
import PageTransition from "@/components/PageTransition";
import EasterEggCookie from "@/components/EasterEggCookie";
import CookieConsent from "@/components/CookieConsent";
import { sectionColorVars } from "@/lib/sectionColors";

const sora = Sora({ variable: "--font-sora", subsets: ["latin"], weight: ["300", "400", "500", "600"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Ryan El R. — Développeur full‑stack",
  description:
    "Portfolio interactif de Ryan, développeur full‑stack : une constellation 3D de ses expériences (CTO chez SK Group, freelance, Maintners), de ses projets (planning, client IPTV, éditeur PDF, facturation) et de ses technologies — Next.js, React, Node.js, TypeScript, MongoDB, Docker, sécurité des applications web.",
  openGraph: {
    title: "Ryan El R. — Développeur full‑stack",
    description: "Constellation 3D interactive des expériences, projets et technologies de Ryan, développeur full‑stack.",
    type: "profile",
    locale: "fr_FR",
  },
};

export const viewport: Viewport = {
  themeColor: "#02040a",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // Couleurs de section exposées en variables CSS (--c-core, --c-experience…), source : src/lib/sectionColors.ts.
    <html lang="fr" suppressHydrationWarning style={sectionColorVars() as React.CSSProperties}>
      <body className={`${sora.variable} ${geistMono.variable} antialiased min-h-dvh flex flex-col bg-void text-ink`}>
        <div
          hidden
          aria-hidden="true"
          dangerouslySetInnerHTML={{
            __html: "<!-- Un easter egg est présent, bonne chance ! -->",
          }}
        />
        <EasterEggCookie />
        {/* Les pages fournissent leur propre <main> : un simple conteneur ici évite deux <main> imbriqués. */}
        <div className="relative flex-1">
          <PageTransition>{children}</PageTransition>
        </div>
        <CookieConsent />
      </body>
    </html>
  );
}
