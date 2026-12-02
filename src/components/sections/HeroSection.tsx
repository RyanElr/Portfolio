"use client";

import { useRef } from "react";
import HeroSpecialties from "@/components/HeroSpecialties";
import Magnetic from "@/components/fx/Magnetic";
import SplitWords from "@/components/fx/SplitWords";
import experiences from "@/data/experiences.json";
import projects from "@/data/projects.json";
import { countTechnologies } from "@/lib/nexusGraph";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/motion";

const STATS = [
  { value: experiences.length, label: "expériences" },
  { value: projects.length, label: "projets" },
  { value: countTechnologies(), label: "technologies" },
];

// Apparition d'entrée : badge, titre mot par mot, puis le reste en cascade.
function intro(el: HTMLElement) {
  const words = el.querySelectorAll("[data-reveal='word']");
  const blocks = el.querySelectorAll("[data-reveal='block']");
  // État de départ appliqué en ligne, puis on lève le masque CSS anti-flash.
  gsap.set(words, { yPercent: 115, rotateX: -70, autoAlpha: 0 });
  gsap.set(blocks, { y: 26, autoAlpha: 0, filter: "blur(10px)" });
  el.setAttribute("data-ready", "");

  const tl = gsap.timeline({ delay: 0.25, defaults: { ease: "expo.out" } });
  tl.to(blocks[0], { y: 0, autoAlpha: 1, filter: "blur(0px)", duration: 0.9 })
    .to(words, { yPercent: 0, rotateX: 0, autoAlpha: 1, duration: 1.2, stagger: 0.075 }, "<0.15")
    .to(Array.from(blocks).slice(1), { y: 0, autoAlpha: 1, filter: "blur(0px)", duration: 1, stagger: 0.12, clearProps: "filter" }, "-=0.8");
}

export default function HeroSection({ onNavigate }: { onNavigate?: (id: "projects" | "contact") => void }) {
  const root = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      if (prefersReducedMotion()) {
        el.setAttribute("data-ready", "");
        return;
      }
      // Hydratation tardive : le filet CSS (1,8 s) a déjà affiché le texte, on ne le remasque pas.
      if (performance.now() > 1700) el.setAttribute("data-ready", "");
      else intro(el);

      // Sortie : le contenu s'éloigne pendant que la caméra plonge vers la section suivante.
      // (pas de filtre ici : il aplatirait la 3D des cartes de spécialités)
      gsap.to(content.current, {
        yPercent: -10,
        autoAlpha: 0,
        ease: "none",
        scrollTrigger: { trigger: el, start: "top top", end: "bottom 25%", scrub: 0.6 },
      });
    },
    { scope: root },
  );

  const go = (id: "projects" | "contact") => (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!onNavigate) return;
    event.preventDefault();
    onNavigate(id);
  };

  return (
    <section ref={root} data-intro className="relative flex min-h-dvh items-center pb-36 pt-28 md:pb-24">
      <div ref={content} className="relative z-10 w-full max-w-2xl">
        {/* Mobile : voile dégradé derrière le bloc texte pour le détacher de la constellation. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-5 -inset-y-8 -z-10 bg-[linear-gradient(180deg,transparent,rgba(2,4,10,0.62)_18%,rgba(2,4,10,0.62)_82%,transparent)] md:hidden"
        />
        <p data-reveal="block" className="pill pill-hot w-fit font-mono text-[9.5px] uppercase tracking-[0.12em] text-dim sm:text-[11px] sm:tracking-[0.22em]">
          <span className="led led-pulse" aria-hidden="true" />
          Portfolio • Next.js • Three.js • GSAP
        </p>

        <h1 className="mt-6 text-[2.35rem] font-semibold leading-[1.06] tracking-tight [perspective:900px] sm:text-6xl lg:text-7xl">
          <SplitWords
            segments={[
              { text: "Ryan, développeur" },
              { text: "Full‑stack", className: "text-gradient-shimmer" },
              { text: "qui aime les interfaces vivantes." },
            ]}
          />
        </h1>

        <p data-reveal="block" className="mt-6 max-w-xl text-base font-light leading-relaxed text-dim [text-shadow:0_1px_14px_rgba(2,4,10,0.95),0_0_2px_rgba(2,4,10,0.9)] sm:text-lg">
          Je conçois et développe des expériences web rapides, propres et animées.
        </p>

        <div data-reveal="block" className="mt-8 flex flex-wrap gap-3">
          <Magnetic>
            <a href="#slide-projects" onClick={go("projects")} className="cta">
              Voir les projets
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
          </Magnetic>
          <Magnetic>
            <a href="#slide-contact" onClick={go("contact")} className="sbtn">
              Me contacter
            </a>
          </Magnetic>
        </div>

        <div data-reveal="block">
          <HeroSpecialties />
        </div>

        <dl data-reveal="block" className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-dim [text-shadow:0_1px_10px_rgba(2,4,10,0.95)]">
          {STATS.map((stat) => (
            <div key={stat.label} className="flex items-baseline gap-1.5">
              <dt className="order-2">{stat.label}</dt>
              <dd className="order-1 font-mono text-base font-medium tabular-nums text-ink">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <p
        data-reveal="block"
        className="absolute bottom-24 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.3em] text-faint md:bottom-10"
      >
        Défile pour explorer <span className="ml-2 inline-block text-cyan animate-bob">↓</span>
      </p>
    </section>
  );
}
