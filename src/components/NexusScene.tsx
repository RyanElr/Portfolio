"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { PerspectiveCamera } from "three";
import { createNexus, type Nexus } from "@/components/nexus/createNexus";
import { nexusSignal, onNexusChange, selectNexus, setNexusHover } from "@/lib/nexusSignal";

type Handle = { nexus: Nexus | null; invalidate: () => void };

/**
 * Constellation 3D plein écran (à charger avec `next/dynamic` sans SSR).
 * Glisser : orbite · pincement (tactile ou pavé tactile) : zoom · clic : ouvre le nœud.
 * La molette fait voyager d'étape en étape (voir NexusApp).
 * Pause quand l'onglet est caché ; rendu à la demande et sans animation
 * automatique si `prefers-reduced-motion`.
 */
export default function NexusScene({ onUnavailable }: { onUnavailable?: () => void }) {
  const [compact, setCompact] = useState<boolean | null>(null);
  const [reduced, setReduced] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const labels = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const handle = useRef<Handle>({ nexus: null, invalidate: () => {} });

  useEffect(() => {
    const small = window.matchMedia("(max-width: 767px)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setCompact(small.matches);
      setReduced(motion.matches);
    };
    const visibility = () => setHidden(document.hidden);
    sync();
    visibility();
    // Détection de WebGL avant de monter le Canvas (le « fallback » de R3F est toujours monté dans <canvas>).
    try {
      const probe = document.createElement("canvas");
      const gl = probe.getContext("webgl2") || probe.getContext("webgl");
      if (!gl) setFailed(true);
      // Libère tout de suite le contexte de test.
      else gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      setFailed(true);
    }
    small.addEventListener("change", sync);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      small.removeEventListener("change", sync);
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  // Sans WebGL, le contenu reste accessible par la recherche, le dock et les panneaux.
  useEffect(() => {
    if (failed) onUnavailable?.();
  }, [failed, onUnavailable]);

  // Glisser pour tourner, molette et pincement pour zoomer, clic pour ouvrir un nœud.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch = 0;
    // Au-delà de ce déplacement (px), c'est un glisser et non un clic : plus tolérant au doigt.
    let dragThreshold = 7;
    let frame = 0;
    let hoverAt: { x: number; y: number } | null = null;
    const local = (event: PointerEvent | WheelEvent) => {
      const rect = el.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const setCursor = (value: string) => { if (el.dataset.cursor !== value) el.dataset.cursor = value; };
    const hover = () => {
      frame = 0;
      const nexus = handle.current.nexus;
      if (!hoverAt || !nexus || pointers.size) return;
      const id = nexus.pick(hoverAt.x, hoverAt.y);
      setNexusHover(id);
      setCursor(id ? "pointer" : "grab");
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      el.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, local(event));
      moved = 0;
      dragThreshold = event.pointerType === "touch" ? 10 : 7;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (event: PointerEvent) => {
      const p = local(event);
      const prev = pointers.get(event.pointerId);
      if (!prev) {
        if (event.pointerType !== "touch") {
          hoverAt = p;
          if (!frame) frame = requestAnimationFrame(hover);
        }
        return;
      }
      const dx = p.x - prev.x;
      const dy = p.y - prev.y;
      pointers.set(event.pointerId, p);
      moved += Math.abs(dx) + Math.abs(dy);
      const nexus = handle.current.nexus;
      if (!nexus) return;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch && d) nexus.zoom(pinch / d);
        pinch = d;
      } else if (moved > dragThreshold) {
        setCursor("grabbing");
        nexus.orbit(dx, dy);
      }
      handle.current.invalidate();
    };
    const up = (event: PointerEvent) => {
      const p = pointers.get(event.pointerId);
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinch = 0;
      if (!p || pointers.size || event.type !== "pointerup") return;
      setCursor("grab");
      if (moved <= dragThreshold) {
        const id = handle.current.nexus?.pick(p.x, p.y) ?? null;
        if (id) selectNexus(id);
        else if (nexusSignal.selected) selectNexus(null);
      }
    };
    // La molette sert au voyage (géré par NexusApp) ; seul le pincement du pavé tactile
    // (wheel + ctrlKey) zoome, en évitant le zoom de la page.
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (!event.ctrlKey) return;
      handle.current.nexus?.zoom(Math.exp(Math.max(-60, Math.min(60, event.deltaY)) * 0.012));
      handle.current.invalidate();
    };
    const leave = () => {
      hoverAt = null;
      setNexusHover(null);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("wheel", wheel);
    };
  }, []);

  return (
    <div className="fixed inset-0 transition-opacity duration-[1400ms] ease-out" style={{ opacity: ready || failed ? 1 : 0 }}>
      <div
        ref={stage}
        role="img"
        aria-label="Constellation 3D : Ryan au centre, relié à ses expériences, projets et technologies. Au clavier, utilise la recherche ou le dock pour ouvrir chaque élément."
        data-cursor="grab"
        className="nexus-stage absolute inset-0"
      >
        {compact !== null && !failed && (
          <Canvas
            key={compact ? "compact" : "full"}
            dpr={[1, compact ? 1.5 : 2]}
            frameloop={hidden ? "never" : reduced ? "demand" : "always"}
            gl={{ antialias: !compact, powerPreference: "high-performance", alpha: false, stencil: false }}
            camera={{ fov: 55, near: 0.1, far: 4000, position: [0, 0, 150] }}
            onCreated={() => setReady(true)}
          >
            <color attach="background" args={["#02040a"]} />
            <fogExp2 attach="fog" args={["#02040a", 0.0038]} />
            <Constellation compact={compact} reduced={reduced} labels={labels} handle={handle} />
          </Canvas>
        )}
        <div ref={labels} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" />
      </div>
      <div className="vignette" aria-hidden="true" />
      {failed && (
        <p role="status" className="glass absolute left-1/2 top-1/2 w-[min(420px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 p-5 text-center text-sm text-dim">
          La vue 3D n’est pas disponible sur cet appareil. Utilise la recherche ou le dock pour parcourir
          les expériences, les projets et les technologies.
        </p>
      )}
    </div>
  );
}

function Constellation({
  compact,
  reduced,
  labels,
  handle,
}: {
  compact: boolean;
  reduced: boolean;
  labels: RefObject<HTMLDivElement | null>;
  handle: RefObject<Handle>;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const [nexus, setNexus] = useState<Nexus | null>(null);

  // Précompilation des shaders une fois la scène montée (voir Nexus.warmup). Le `root` doit déjà
  // être dans la scène : on attend la frame suivante, après le montage du <primitive>.
  useEffect(() => {
    if (!nexus) return;
    // En production, pas de lecture des journaux de compilation des shaders (coûteuse, et utile
    // seulement pour déboguer) : c'est l'essentiel du blocage mesuré au premier usage.
    if (process.env.NODE_ENV === "production") gl.debug.checkShaderErrors = false;
    const id = requestAnimationFrame(() => {
      try {
        nexus.warmup(gl, camera, scene);
      } catch {
        // Une précompilation ratée n'empêche pas le rendu : les shaders se compileront au premier usage.
      }
    });
    return () => cancelAnimationFrame(id);
  }, [nexus, gl, camera, scene]);
  const time = useRef(0);

  // Construit la scène (et la libère au démontage ou au changement de mode).
  useEffect(() => {
    const instance = createNexus({ compact, reduced });
    const shared = handle.current;
    instance.mountLabels(labels.current);
    setNexus(instance);
    shared.nexus = instance;
    return () => {
      shared.nexus = null;
      instance.dispose();
      setNexus(null);
    };
  }, [compact, reduced, labels, handle]);

  // Rendu « à la demande » (mouvement réduit) : on redessine sur interaction et changement d'état.
  useEffect(() => {
    handle.current.invalidate = () => invalidate();
    if (!reduced) return;
    const redraw = () => invalidate();
    window.addEventListener("resize", redraw);
    const stop = onNexusChange(redraw);
    redraw();
    return () => {
      window.removeEventListener("resize", redraw);
      stop();
    };
  }, [reduced, invalidate, nexus, handle]);

  useFrame((_, delta) => {
    if (!nexus) return;
    const dt = reduced ? 0 : Math.min(delta, 0.05);
    time.current += dt;
    nexus.update({
      dt,
      time: time.current,
      selectedId: nexusSignal.selected,
      focusId: nexusSignal.focus,
      hoveredId: nexusSignal.hovered,
      hidden: nexusSignal.hidden,
      boost: nexusSignal.boost,
      burstAge: nexusSignal.coreBurst ? performance.now() - nexusSignal.coreBurst : Infinity,
      recenter: nexusSignal.recenter,
      camera,
      width: size.width,
      height: size.height,
      ui: nexusSignal.ui,
    });
    // L'onde du noyau demande quelques images même en rendu à la demande.
    if (reduced && nexusSignal.coreBurst && performance.now() - nexusSignal.coreBurst < 1600) invalidate();
  });

  return nexus ? <primitive object={nexus.root} dispose={null} /> : null;
}
