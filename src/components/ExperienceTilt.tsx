"use client";

import { useEffect, useRef, type ReactNode, type PointerEvent } from "react";

/**
 * Carte inclinable en 3D avec bordure lumineuse qui suit la souris.
 * Expose sur la surface les variables CSS --tilt-x/--tilt-y, --light-x/--light-y,
 * --lift et --shine (0 → 1). Inactif au tactile et en mouvement réduit.
 */
export default function ExperienceTilt({
  children,
  className = "",
  surfaceClassName = "rounded-[14px]",
  maxX = 9,
  maxY = 12,
  lift = 8,
}: {
  children: ReactNode;
  className?: string;
  surfaceClassName?: string;
  /** Rotation maximale en degrés sur chaque axe. */
  maxX?: number;
  maxY?: number;
  lift?: number;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const allowed = useRef(false);
  // Les valeurs amorties suivent la cible du pointeur : la carte glisse au lieu de sauter.
  const target = useRef({ x: 0.5, y: 0.5, active: 0 });
  const current = useRef({ x: 0.5, y: 0.5, active: 0 });
  const last = useRef(0);

  useEffect(() => {
    const query = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    const update = () => {
      allowed.current = query.matches;
      if (!query.matches) {
        cancelAnimationFrame(frame.current);
        frame.current = 0;
        target.current = { x: 0.5, y: 0.5, active: 0 };
        current.current = { ...target.current };
        surface.current?.removeAttribute("style");
      }
    };
    update();
    query.addEventListener("change", update);
    return () => { query.removeEventListener("change", update); cancelAnimationFrame(frame.current); };
  }, []);

  const step = (now: number) => {
    const card = surface.current;
    const t = target.current;
    const c = current.current;
    // Amortissement proportionnel au temps écoulé : même ressenti à 60 et 120 Hz.
    const frames = last.current ? Math.min(4, (now - last.current) / 16.67) : 1;
    last.current = now;
    const follow = 1 - Math.pow(1 - 0.14, frames);
    const fade = 1 - Math.pow(1 - 0.12, frames);
    c.x += (t.x - c.x) * follow;
    c.y += (t.y - c.y) * follow;
    c.active += (t.active - c.active) * fade;
    if (card) {
      card.style.setProperty("--tilt-x", `${((0.5 - c.y) * 2 * maxX * c.active).toFixed(3)}deg`);
      card.style.setProperty("--tilt-y", `${((c.x - 0.5) * 2 * maxY * c.active).toFixed(3)}deg`);
      card.style.setProperty("--light-x", `${(c.x * 100).toFixed(2)}%`);
      card.style.setProperty("--light-y", `${(c.y * 100).toFixed(2)}%`);
      card.style.setProperty("--lift", `${(-lift * c.active).toFixed(2)}px`);
      card.style.setProperty("--shine", c.active.toFixed(3));
    }
    const settled = Math.abs(t.x - c.x) + Math.abs(t.y - c.y) + Math.abs(t.active - c.active) < 0.001;
    if (settled) last.current = 0;
    if (settled && t.active === 0) {
      frame.current = 0;
      card?.removeAttribute("style");
      return;
    }
    frame.current = settled ? 0 : requestAnimationFrame(step);
  };
  const run = () => { if (!frame.current) frame.current = requestAnimationFrame(step); };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!allowed.current || event.pointerType === "touch") return;
    // On mesure l'enveloppe immobile, jamais la carte inclinée.
    const bounds = event.currentTarget.getBoundingClientRect();
    target.current = {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
      active: 1,
    };
    run();
  };
  const reset = () => {
    if (!allowed.current) return;
    target.current = { x: 0.5, y: 0.5, active: 0 };
    run();
  };
  return (
    <div className={`tilt-perspective ${className}`} onPointerMove={move} onPointerLeave={reset} onPointerCancel={reset}>
      <div ref={surface} className={`tilt-surface glow-card ${surfaceClassName}`}>
        {children}
      </div>
    </div>
  );
}
