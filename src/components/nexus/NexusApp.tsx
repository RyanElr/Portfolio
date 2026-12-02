"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import AmbientAudio from "@/components/AmbientAudio";
import CookieIcon from "@/components/CookieIcon";
import NexusBackdrop from "@/components/NexusBackdrop";
import NexusPanel from "@/components/nexus/NexusPanel";
import NexusSearch from "@/components/nexus/NexusSearch";
import ContactModal from "@/components/nexus/ContactModal";
import NexusJourney, { useJourneyInput } from "@/components/nexus/NexusJourney";
import experiences from "@/data/experiences.json";
import projects from "@/data/projects.json";
import { openCookiePreferences } from "@/lib/consent";
import { GROUP_COLORS, countTechnologies, getNexusIndex, type NexusGroup } from "@/lib/nexusGraph";
import {
  getNexusVersion,
  groupSelection,
  nexusSignal,
  onNexusChange,
  recenterNexus,
  selectNexus,
  setContactOpen,
  setUiFrame,
  toggleGroup,
} from "@/lib/nexusSignal";

const DOCK: { group: Exclude<NexusGroup, "core">; label: string; count: number }[] = [
  { group: "experience", label: "Expériences", count: experiences.length },
  { group: "project", label: "Projets", count: projects.length },
  { group: "tech", label: "Technos", count: countTechnologies() },
];

/**
 * Interface plein écran centrée sur la constellation, à la manière de Neural Nexus :
 * marque et statistiques, recherche, outils, dock des groupes, panneau de détail,
 * modale de contact et toast. Tout le contenu est joignable au clavier par la
 * recherche et le dock.
 */
export default function NexusApp() {
  useSyncExternalStore(onNexusChange, getNexusVersion, () => 0);
  const [webgl, setWebgl] = useState(true);
  const selected = nexusSignal.selected;
  const hidden = nexusSignal.hidden;
  const toast = nexusSignal.toast;
  const top = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLElement>(null);
  // Molette / pavé tactile et clavier : voyage d'étape en étape.
  useJourneyInput();

  // Mesure réelle de la barre du haut et du dock : cadrage de la caméra et place du panneau
  // (variables CSS --nx-top et --nx-dock).
  useEffect(() => {
    const measure = () => {
      const bar = top.current?.getBoundingClientRect();
      const base = dock.current?.getBoundingClientRect();
      if (!bar || !base) return;
      const root = document.documentElement;
      root.style.setProperty("--nx-top", `${Math.ceil(bar.bottom)}px`);
      root.style.setProperty("--nx-dock", `${Math.ceil(window.innerHeight - base.top)}px`);
      setUiFrame(Math.ceil(bar.bottom), Math.floor(base.top));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (top.current) observer.observe(top.current);
    if (dock.current) observer.observe(dock.current);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Liens directs : /?open=contact | experience | project | tech | identifiant de nœud.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("open")) return;
    const open = params.get("open") ?? "";
    if (open === "contact") setContactOpen(true);
    else if (open === "experience" || open === "project" || open === "tech") selectNexus(groupSelection(open));
    else if (getNexusIndex().byId.has(open)) selectNexus(open);
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const onUnavailable = useCallback(() => setWebgl(false), []);

  const goGroup = (group: NexusGroup) => {
    const id = groupSelection(group);
    if (hidden.has(group)) toggleGroup(group);
    selectNexus(selected === id ? null : id);
  };
  const eye = (group: NexusGroup) => {
    // Masquer le groupe ouvert (ou le nœud ouvert qui en fait partie) ferme le panneau.
    if (!hidden.has(group)) {
      const node = selected ? getNexusIndex().byId.get(selected) : undefined;
      if (selected === groupSelection(group) || node?.group === group) selectNexus(null);
    }
    toggleGroup(group);
  };

  return (
    <main className="nexus-app">
      <NexusBackdrop onUnavailable={onUnavailable} />

      <h1 className="sr-only">Ryan El R. — Développeur full‑stack : expériences, projets et technologies</h1>

      <div ref={top} className="nx-top">
        <div className="glass nx-brand">
          <button type="button" onClick={() => selectNexus("core")} className="text-left" aria-label="À propos de Ryan">
            <span className="block text-[15px] font-semibold tracking-[0.14em] text-gradient">RYAN EL R.</span>
            <span className="nx-sub block text-[11.5px] text-faint">Développeur full‑stack</span>
          </button>
          <p className="nx-stats">
            <span><b>{experiences.length}</b> expériences</span>
            <span><b>{projects.length}</b> projets</span>
            <span><b>{countTechnologies()}</b> technos</span>
          </p>
        </div>

        <NexusSearch />

        <div className="nx-tools">
          <button type="button" data-section="contact" onClick={() => setContactOpen(true)} className="cta nx-ibtn" aria-label="Me contacter">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3 7 9 6 9-6" />
            </svg>
            <span className="nx-t">Me contacter</span>
          </button>
          <button type="button" onClick={recenterNexus} className="glass nx-ibtn" aria-label="Recentrer la vue">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
            </svg>
            <span className="nx-t">Recentrer</span>
          </button>
          <AmbientAudio inline />
          <button type="button" onClick={openCookiePreferences} className="glass nx-ibtn" aria-label="Gérer les cookies" title="Gérer les cookies">
            <CookieIcon size={18} />
          </button>
        </div>
      </div>

      {webgl && <p className="nx-hint" aria-hidden="true">Molette pour voyager · glisser pour tourner</p>}

      <NexusJourney />

      <nav ref={dock} className="glass nx-dock" aria-label="Groupes de la constellation">
        {DOCK.map(({ group, label, count }) => {
          const isHidden = hidden.has(group);
          const isActive = selected === groupSelection(group);
          return (
            <div
              key={group}
              className="nx-chip"
              data-off={isHidden || undefined}
              data-active={isActive || undefined}
              style={{ "--chip": GROUP_COLORS[group] } as CSSProperties}
            >
              <button type="button" className="nx-go" onClick={() => goGroup(group)} aria-pressed={isActive}>
                <span className="nx-dot" aria-hidden="true" />
                {label}
                <span className="nx-n">{count}</span>
              </button>
              <button
                type="button"
                className="nx-eye"
                onClick={() => eye(group)}
                aria-pressed={!isHidden}
                aria-label={`${isHidden ? "Afficher" : "Masquer"} le groupe ${label}`}
              >
                {isHidden ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.4 5.2A9.6 9.6 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.1 6.1C3.6 7.8 2 12 2 12s4 7 10 7a9.5 9.5 0 0 0 4-.9" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          );
        })}
      </nav>

      {!webgl && <span className="sr-only" role="status">Vue 3D indisponible : la recherche et le dock restent utilisables.</span>}

      <NexusPanel />
      <ContactModal />

      {toast && (
        <div key={toast.id} role="status" data-section="contact" className="glass nx-toast">
          <span className="led led-ok" aria-hidden="true" />
          {toast.text}
        </div>
      )}
    </main>
  );
}
