"use client";

import { useRef, type ReactNode } from "react";
import SplitWords from "@/components/fx/SplitWords";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/motion";

/**
 * En-tête de section : numéro + filet lumineux, titre en dégradé révélé
 * mot par mot, puis description. Joué à l'entrée dans l'écran.
 */
export default function SectionHeading({
  index,
  kicker,
  title,
  children,
  className = "",
}: {
  index: string;
  kicker: string;
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el || prefersReducedMotion()) return;
      const tl = gsap.timeline({
        scrollTrigger: { trigger: el, start: "top 85%", toggleActions: "play none none reverse" },
      });
      tl.from("[data-kicker]", { autoAlpha: 0, x: -18, duration: 0.6, ease: "power3.out" })
        .from("[data-line]", { scaleX: 0, duration: 0.8, ease: "expo.out" }, "<0.1")
        .from(
          "[data-reveal='word']",
          { yPercent: 110, rotateX: -60, autoAlpha: 0, duration: 1, stagger: 0.07, ease: "expo.out" },
          "<0.05",
        )
        .from("[data-desc]", { autoAlpha: 0, y: 16, filter: "blur(8px)", duration: 0.9, ease: "power3.out", clearProps: "filter" }, "<0.25");
    },
    { scope: ref },
  );

  return (
    <header ref={ref} className={`relative isolate mb-8 max-w-2xl ${className}`}>
      {/* Voile sombre diffus : garde l'intro lisible quand la constellation passe derrière. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-8 -inset-y-6 -z-10 rounded-[28px] bg-[radial-gradient(ellipse_at_35%_50%,rgba(2,4,10,0.82),rgba(2,4,10,0.55)_55%,transparent_80%)] blur-md"
      />
      <div data-kicker className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.3em] text-dim">
        <span className="text-accent">{index}</span>
        <span data-line className="h-px w-12 origin-left bg-gradient-to-r from-accent to-transparent shadow-[0_0_8px_var(--accent)]" />
        <span>{kicker}</span>
      </div>
      <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl [perspective:800px]">
        <SplitWords segments={[{ text: title, className: "text-accent-gradient" }]} />
      </h2>
      {children && (
        <div data-desc className="mt-3 max-w-xl text-sm font-light leading-relaxed text-dim sm:text-base">
          {children}
        </div>
      )}
    </header>
  );
}
