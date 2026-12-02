"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AmbientAudio from "@/components/AmbientAudio";
import NexusBackdrop from "@/components/NexusBackdrop";
import HeroSection from "@/components/sections/HeroSection";
import ExperiencesSection from "@/components/sections/ExperiencesSection";
import ProjectsSection from "@/components/sections/ProjectsSection";
import ContactSection from "@/components/sections/ContactSection";
import { ScrollTrigger, prefersReducedMotion } from "@/lib/motion";
import { SECTION_ACCENT } from "@/lib/sectionColors";

type SectionId = "hero" | "experiences" | "projects" | "contact";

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

const SECTIONS: { id: SectionId; label: string; icon: React.ReactNode }[] = [
  { id: "hero", label: "Accueil", icon: <IconHome /> },
  { id: "experiences", label: "Expériences", icon: <IconBriefcase /> },
  { id: "projects", label: "Projets", icon: <IconGrid /> },
  { id: "contact", label: "Contact", icon: <IconMail /> },
];

const pad = (value: number) => String(value).padStart(2, "0");

function scrollToSection(id: SectionId) {
  document.getElementById(`slide-${id}`)?.scrollIntoView({
    behavior: prefersReducedMotion() ? "instant" : "smooth",
  });
}

export default function DiscreteSliderLayout() {
  const [activeIndex, setActiveIndex] = useState(0);
  // 0 → 3 : chaque unité correspond à l'entrée d'une section dans l'écran ; pilote la scène 3D.
  const progress = useRef(0);
  // 0 → 1 sur toute la page : rotation continue de la caméra et barre de progression.
  const drift = useRef(0);
  const bar = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement>(null);

  const handleNavigate = useCallback((index: number) => scrollToSection(SECTIONS[index].id), []);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      const tops = SECTIONS.map(({ id }) => document.getElementById(`slide-${id}`)?.getBoundingClientRect().top ?? 0);
      let index = 0;
      for (let i = 1; i < tops.length; i++) if (tops[i] <= vh * 0.4) index = i;
      setActiveIndex(index);
      // La transition vers la section i se joue pendant que son haut traverse l'écran.
      let stage = 0;
      for (let i = 1; i < tops.length; i++) stage += Math.min(1, Math.max(0, 1 - tops[i] / vh));
      progress.current = stage;
      const max = document.documentElement.scrollHeight - vh;
      drift.current = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${drift.current.toFixed(4)})`;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  // Les sections changent de hauteur après montage (deck ou liste, images) : on recalcule les déclencheurs.
  useEffect(() => {
    const node = main.current;
    if (!node) return;
    let timer = 0;
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => ScrollTrigger.refresh(), 150);
    });
    observer.observe(node);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="relative isolate min-h-dvh font-sans">
      <NexusBackdrop />

      {/* Indicateur de progression : prend la couleur de la section courante. */}
      <div
        aria-hidden="true"
        className="accent-scope fixed inset-x-0 top-0 z-[55] h-[2px] bg-white/[0.04]"
        style={{ "--accent": SECTION_ACCENT[SECTIONS[activeIndex].id] } as React.CSSProperties}
      >
        <div
          ref={bar}
          className="h-full origin-left bg-gradient-to-r from-accent/40 to-accent shadow-[0_0_12px_var(--accent)]"
          style={{ transform: "scaleX(0)" }}
        />
      </div>

      <AmbientAudio />
      <NexusNav activeIndex={activeIndex} onNavigate={handleNavigate} />

      <main ref={main} className="relative z-10 w-full">
        <Slide id="hero" noPaddingTop>
          <HeroSection onNavigate={(id) => scrollToSection(id)} />
        </Slide>

        <Slide id="experiences">
          <ExperiencesSection />
        </Slide>

        <Slide id="projects">
          <ProjectsSection />
        </Slide>

        <Slide id="contact">
          <div className="flex flex-1 flex-col">
            <ContactSection />
          </div>
        </Slide>
      </main>
    </div>
  );
}

function Slide({ id, children, noPaddingTop = false }: { id: SectionId; children: React.ReactNode; noPaddingTop?: boolean }) {
  return (
    <section
      id={`slide-${id}`}
      data-section={id}
      aria-label={SECTIONS.find((s) => s.id === id)?.label}
      // overflow-x: clip coupe les cartes inclinées pendant leur révélation sans casser le sticky du deck.
      className={`relative min-h-dvh scroll-mt-0 overflow-x-clip px-5 md:px-8 ${noPaddingTop ? "" : "pt-24 pb-28 md:pb-16"}`}
    >
      <div className="mx-auto w-full max-w-6xl">{children}</div>
    </section>
  );
}

function NexusNav({ activeIndex, onNavigate }: { activeIndex: number; onNavigate: (index: number) => void }) {
  // La pastille active et le dock prennent la couleur de la section courante (transition animée).
  const accent = { "--accent": SECTION_ACCENT[SECTIONS[activeIndex].id] } as React.CSSProperties;
  const list = useRef<HTMLDivElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  // Pastille lumineuse qui glisse sous l'entrée active (bureau).
  useEffect(() => {
    const place = () => {
      const button = buttons.current[activeIndex];
      const pill = indicator.current;
      if (!button || !pill) return;
      pill.style.width = `${button.offsetWidth}px`;
      pill.style.transform = `translateX(${button.offsetLeft}px)`;
      pill.style.opacity = "1";
    };
    place();
    const observer = new ResizeObserver(place);
    if (list.current) observer.observe(list.current);
    return () => observer.disconnect();
  }, [activeIndex]);

  return (
    <>
      {/* Bureau : barre en verre en haut */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-50 hidden md:block">
        <div className="mx-auto mt-4 flex max-w-6xl items-center justify-between gap-4 px-8">
          <button
            type="button"
            onClick={() => onNavigate(0)}
            className="glass glass-hover pointer-events-auto px-4 py-2 text-left"
            aria-label="Revenir en haut de page"
          >
            <span className="block text-[13px] font-semibold tracking-[0.16em] text-gradient">RYAN EL R.</span>
            <span className="block text-[11px] text-faint">Développeur full‑stack</span>
          </button>

          <nav aria-label="Sections" className="glass accent-scope pointer-events-auto" style={accent}>
            <div ref={list} className="relative flex p-1">
              <span
                ref={indicator}
                aria-hidden="true"
                className="absolute inset-y-1 left-0 rounded-[10px] bg-accent/[0.14] opacity-0 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--accent)_40%,transparent),0_0_18px_-4px_var(--accent)] transition-[transform,width] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
              />
              {SECTIONS.map(({ id, label }, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={id}
                    ref={(node) => { buttons.current[idx] = node; }}
                    type="button"
                    onClick={() => onNavigate(idx)}
                    aria-current={isActive ? "true" : undefined}
                    className={`relative rounded-[10px] px-3.5 py-2 text-[13px] transition-colors duration-300 ${isActive ? "text-ink" : "text-dim hover:text-ink"}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="glass accent-scope pointer-events-auto flex items-center gap-2 px-3 py-2 font-mono text-[11px] tabular-nums text-dim" style={accent} aria-hidden="true">
            <span className="led led-pulse" />
            <span className="text-ink">{pad(activeIndex + 1)}</span>
            <span className="text-faint">/ {pad(SECTIONS.length)}</span>
          </div>
        </div>
      </header>

      {/* Mobile : dock en verre en bas, comme Neural Nexus */}
      <nav
        aria-label="Sections"
        className="glass accent-scope fixed bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] left-1/2 z-50 flex max-w-[calc(100%-24px)] -translate-x-1/2 gap-1 p-1.5 md:hidden"
        style={accent}
      >
        {SECTIONS.map(({ id, label, icon }, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(idx)}
              aria-current={isActive ? "true" : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-[10px] border px-2.5 py-1.5 text-[10px] transition-colors duration-300 ${isActive ? "border-rim-hot bg-accent/[0.08] text-ink" : "border-transparent text-dim"}`}
            >
              <span className={`h-5 w-5 ${isActive ? "text-accent drop-shadow-[0_0_6px_var(--accent)]" : ""}`}>{icon}</span>
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
