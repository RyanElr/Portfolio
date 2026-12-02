"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";

const LINKS = [
  { href: "/", label: "Accueil", icon: <IconHome /> },
  { href: "/experiences", label: "Expériences", icon: <IconBriefcase /> },
  { href: "/projects", label: "Projets", icon: <IconGrid /> },
  { href: "/contact", label: "Contact", icon: <IconMail /> },
];

/** Navigation des pages secondaires : barre en verre (bureau) et dock en bas (mobile). */
export default function Header() {
  const pathname = usePathname();

  return (
    <>
      <header className="pointer-events-none sticky top-0 z-40 hidden w-full sm:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 pt-4">
          <Link href="/" className="glass glass-hover pointer-events-auto px-4 py-2">
            <span className="block text-[13px] font-semibold tracking-[0.16em] text-gradient">RYAN EL R.</span>
            <span className="block text-[11px] text-faint">Développeur full‑stack</span>
          </Link>
          <nav aria-label="Pages" className="glass pointer-events-auto flex p-1">
            {LINKS.slice(1).map(({ href, label }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-[10px] px-3.5 py-2 text-[13px] transition-colors ${active
                    ? "bg-accent/[0.13] text-ink shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--accent)_35%,transparent)]"
                    : "text-dim hover:text-ink"
                    }`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Mobile : dock en verre */}
      <nav
        aria-label="Pages"
        className="glass fixed bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] left-1/2 z-50 flex max-w-[calc(100%-24px)] -translate-x-1/2 gap-1 p-1.5 sm:hidden"
      >
        {LINKS.map(({ href, label, icon }) => (
          <NavItem key={href} href={href} label={label} active={pathname === href}>
            {icon}
          </NavItem>
        ))}
      </nav>
    </>
  );
}

function NavItem({ href, label, active, children }: { href: string; label: string; active?: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex flex-col items-center gap-0.5 rounded-[10px] border px-2.5 py-1.5 text-[10px] transition-colors ${active ? "border-rim-hot bg-accent/[0.07] text-ink" : "border-transparent text-dim"}`}
    >
      <span className={`h-5 w-5 ${active ? "text-accent drop-shadow-[0_0_6px_var(--accent)]" : ""}`}>{children}</span>
      <span>{label}</span>
    </Link>
  );
}

/* --- Icônes --- */
function IconHome() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}

function IconBriefcase() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M3 13h18" />
    </svg>
  );
}

function IconGrid() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  );
}

function IconMail() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}
