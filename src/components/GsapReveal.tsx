"use client";

import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/motion";

type GsapRevealProps = {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  /** Bascule l'élément en 3D à l'entrée, au lieu du léger flou par défaut. */
  rotateX?: number;
  className?: string;
};

/** Révélation au défilement (montée + flou qui se dissipe). Désactivée en mouvement réduit. */
export default function GsapReveal({ children, delay = 0, y = 40, rotateX, className }: GsapRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el || prefersReducedMotion()) return;
      gsap.fromTo(
        el,
        rotateX === undefined
          ? { autoAlpha: 0, y, filter: "blur(10px)" }
          : { autoAlpha: 0, y, rotateX, transformPerspective: 1100, transformOrigin: "50% 100%" },
        {
          autoAlpha: 1,
          y: 0,
          ...(rotateX === undefined ? { filter: "blur(0px)" } : { rotateX: 0 }),
          duration: 1.1,
          ease: "power4.out",
          delay,
          clearProps: "filter",
          scrollTrigger: {
            trigger: el,
            start: "top 85%",
            toggleActions: "play none none reverse",
          },
        },
      );
    },
    { scope: ref, dependencies: [delay, y, rotateX] },
  );

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
