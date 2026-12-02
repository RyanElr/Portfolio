"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import experiences from "@/data/experiences.json";
import projects from "@/data/projects";
import { formatDate } from "@/components/ExperienceCard";
import { ProjectDetailModal } from "@/components/sections/ProjectsSection";
import {
  FAMILY_LABELS,
  GROUP_COLORS,
  JOURNEY,
  GROUP_LABELS,
  countTechnologies,
  getNexusIndex,
  techId,
  type NexusGroup,
  type NexusNode,
  type TechFamily,
} from "@/lib/nexusGraph";
import { getSelected, onNexusChange, selectNexus, setContactOpen, setPanelRect, stepBy } from "@/lib/nexusSignal";
import { stepLabel } from "@/components/nexus/NexusJourney";

// `trigger` : bouton « Voir la galerie », qui retrouve le focus à la fermeture
// (un clic ne lui donne pas toujours le focus, par exemple dans Safari).
type Gallery = { id: string; origin: DOMRect; trigger: HTMLElement };

const GROUP_TITLES: Record<NexusGroup, string> = {
  core: "À propos",
  experience: "Expériences",
  project: "Projets",
  tech: "Technologies",
};

/**
 * Panneau de détail (comme le panneau de Neural Nexus) : à droite sur ordinateur,
 * en feuille basse sur mobile. Affiche un nœud (expérience, projet, techno), le noyau
 * (« À propos ») ou la liste d'un groupe ouvert depuis le dock. Non modal.
 */
export default function NexusPanel() {
  const selected = useSyncExternalStore(onNexusChange, getSelected, () => null);
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const aside = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const imageBox = useRef<HTMLDivElement>(null);
  const galleryOpen = useRef(false);
  useEffect(() => { galleryOpen.current = gallery !== null; }, [gallery]);

  const index = getNexusIndex();
  const group = selected?.startsWith("group:") ? (selected.slice(6) as NexusGroup) : null;
  const node = selected && !group ? index.byId.get(selected) : undefined;
  const open = Boolean(node || group);

  // Focus sur le titre à l'ouverture et à chaque changement de contenu.
  // Le contenu repart du haut à chaque nouveau nœud (voyage d'étape en étape).
  useEffect(() => {
    if (selected) title.current?.focus({ preventScroll: true });
    if (content.current) content.current.scrollTop = 0;
  }, [selected]);

  // Rectangle réel du panneau (hors animation d'entrée) : la caméra cadre le nœud dans l'espace restant.
  useEffect(() => {
    const el = aside.current;
    if (!open || !el) return;
    const measure = () => setPanelRect({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      setPanelRect(null);
    };
  }, [open]);

  // Échap ferme le panneau, sauf si une fenêtre passe devant (galerie, contact, préférences cookies) :
  // elle gère alors sa propre fermeture.
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || galleryOpen.current) return;
      if (document.querySelector("dialog[open], [aria-modal='true']")) return;
      selectNexus(null);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);

  if (!open) return null;

  const kind: NexusGroup = group ?? node!.group;
  const color = GROUP_COLORS[kind];
  const heading = group ? GROUP_TITLES[group] : node!.label;
  const badge = group ? `${countOf(group)} ${group === "experience" ? "expériences" : group === "project" ? "projets" : "technologies"}` : node!.group === "core" ? "À propos" : GROUP_LABELS[node!.group];
  const related = node ? (index.neighbors.get(node.id) ?? []).filter((n) => n.group !== "core") : [];
  // Étape du voyage affichée dans le panneau (expériences, projets et noyau).
  const step = node ? JOURNEY.indexOf(node.id) : -1;

  // Rendu dans <body>, au-dessus de la scène et de la barre d'outils.
  return createPortal(
    <>
      <aside
        ref={aside}
        role="dialog"
        aria-modal="false"
        aria-labelledby="nexus-panel-title"
        className="nexus-panel nx-panel-pos accent-scope glass-strong fixed z-[40] flex flex-col overflow-hidden"
        style={{ "--accent": color } as CSSProperties}
      >
        {/* Poignée décorative (mobile) */}
        <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 flex-none rounded-full bg-white/15 md:hidden" />

        <header className="nx-panel-head relative flex-none border-b border-rim px-5 pb-3 pt-4">
          <div className="mr-11 flex flex-wrap items-center justify-between gap-2">
            <p className="pill w-fit border-accent/40 bg-accent/10 font-mono text-[10px] uppercase tracking-[0.18em] text-accent">
              <span className="led" aria-hidden="true" />
              {badge}
            </p>
            {step >= 0 && (
              <div className="nx-steps" role="group" aria-label="Voyage">
                <button type="button" onClick={() => stepBy(-1)} disabled={step === 0} aria-label="Étape précédente">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
                </button>
                <span aria-live="polite" aria-atomic="true">
                  <span className="sr-only">Étape </span>
                  {stepLabel(step)}
                </span>
                <button type="button" onClick={() => stepBy(1)} disabled={step === JOURNEY.length - 1} aria-label="Étape suivante">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
                </button>
              </div>
            )}
          </div>
          <h2
            id="nexus-panel-title"
            ref={title}
            tabIndex={-1}
            className="mr-10 mt-3 text-xl font-medium leading-tight text-ink outline-none"
          >
            {heading}
          </h2>
          <button
            type="button"
            onClick={() => selectNexus(null)}
            aria-label="Fermer le panneau"
            className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-lg text-xl text-dim transition-colors hover:bg-white/5 hover:text-ink"
          >
            ×
          </button>
        </header>

        {/* Le contenu garde au moins la moitié de la hauteur ; « Liés » défile dans 30 % au plus. */}
        <div
          ref={content}
          data-panel-content
          tabIndex={0}
          role="region"
          aria-label={`Détails : ${heading}`}
          className="min-h-[50%] flex-1 overflow-y-auto px-5 py-4 text-sm font-light leading-relaxed text-[#CFE0F2]">
          {group && <GroupDetail group={group} />}
          {node?.group === "core" && <AboutDetail />}
          {node?.group === "experience" && <ExperienceDetail id={node.id} />}
          {node?.group === "project" && (
            <ProjectDetail
              id={node.id}
              imageBox={imageBox}
              onGallery={(trigger) => {
                const origin = imageBox.current?.getBoundingClientRect();
                if (origin) setGallery({ id: node.id, origin, trigger });
              }}
            />
          )}
          {node?.group === "tech" && <TechDetail node={node} related={related} />}
        </div>

        {related.length > 0 && (
          <footer className="max-h-[30%] min-h-0 shrink overflow-y-auto border-t border-rim px-5 pb-4 pt-3">
            <h3 className="mb-2 text-xs font-medium text-dim">Liés ({related.length})</h3>
            <div className="flex flex-wrap gap-1.5">
              {related.map((n) => <NodeChip key={n.id} node={n} />)}
            </div>
          </footer>
        )}
      </aside>

      {gallery && (() => {
        const project = projects.find((p) => p.id === gallery.id);
        return project
          ? <ProjectDetailModal project={project} originRect={gallery.origin} returnFocus={gallery.trigger} onClose={() => setGallery(null)} />
          : null;
      })()}
    </>,
    document.body,
  );
}

function countOf(group: NexusGroup) {
  if (group === "experience") return experiences.length;
  if (group === "project") return projects.length;
  if (group === "tech") return countTechnologies();
  return 1;
}

/** Pastille cliquable vers un autre nœud. */
function NodeChip({ node }: { node: NexusNode }) {
  return (
    <button
      type="button"
      onClick={() => selectNexus(node.id)}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-rim bg-white/[0.03] px-3 py-1 text-[12px] text-ink transition-colors hover:border-[var(--chip)] md:min-h-0 md:px-2.5"
      style={{ "--chip": GROUP_COLORS[node.group] } as CSSProperties}
    >
      <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: GROUP_COLORS[node.group], boxShadow: `0 0 8px ${GROUP_COLORS[node.group]}` }} />
      {node.label}
    </button>
  );
}

function TechChips({ tech }: { tech: string[] }) {
  const index = getNexusIndex();
  return (
    <div className="flex flex-wrap gap-1.5">
      {tech.map((label) => {
        const node = index.byId.get(techId(label));
        // Libellé canonique du graphe (normalisation unique dans nexusGraph.ts).
        return node ? <NodeChip key={label} node={node} /> : <span key={label} className="pill text-[12px] text-dim">{label}</span>;
      })}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 first:mt-0">
      <h3 className="mb-2 text-[13px] font-semibold text-ink">{title}</h3>
      {children}
    </section>
  );
}

function ExperienceDetail({ id }: { id: string }) {
  const exp = experiences.find((e) => e.id === id);
  if (!exp) return null;
  return (
    <>
      <p className="text-base font-medium text-ink">{exp.poste}</p>
      <p className="mt-1 font-mono text-[11px] text-faint">
        {formatDate(exp.debut)} → {formatDate(exp.fin)}
        {exp.lieu ? ` · ${exp.lieu}` : ""}
      </p>
      <Section title="Missions">
        <ul className="space-y-2">
          {exp.missions.map((m, i) => (
            <li key={i} className="flex gap-2.5">
              <span aria-hidden="true" className="mt-[0.6rem] h-1 w-1 flex-none rounded-full bg-accent shadow-[0_0_8px_var(--accent)]" />
              {m}
            </li>
          ))}
        </ul>
      </Section>
      {(() => {
        // Projets réalisés pendant cette expérience.
        const work = projects.filter((p) => p.experience === exp.id);
        return work.length > 0 ? (
          <Section title="Projets">
            <ul className="space-y-1.5">
              {work.map((p) => (
                <li key={p.id}>
                  <NodeRow id={p.id} label={p.titre} detail={p.sousTitre} color={GROUP_COLORS.project} />
                </li>
              ))}
            </ul>
          </Section>
        ) : null;
      })()}
      <Section title="Technologies">
        <TechChips tech={exp.tech} />
      </Section>
    </>
  );
}

function ProjectDetail({ id, imageBox, onGallery }: { id: string; imageBox: React.RefObject<HTMLDivElement | null>; onGallery: (trigger: HTMLElement) => void }) {
  const project = projects.find((p) => p.id === id);
  if (!project) return null;
  const count = project.images.length || (project.image ? 1 : 0);
  return (
    <>
      {project.sousTitre && <p className="text-base font-medium text-ink">{project.sousTitre}</p>}
      {(() => {
        // Expérience pendant laquelle le projet a été réalisé.
        const exp = project.experience ? experiences.find((e) => e.id === project.experience) : undefined;
        return exp ? (
          <button
            type="button"
            onClick={() => selectNexus(exp.id)}
            className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-[10px] border border-rim bg-white/[0.03] px-3 text-[13px] text-ink transition-colors hover:border-[color-mix(in_oklab,var(--c-experience)_60%,transparent)] md:min-h-8"
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: GROUP_COLORS.experience, boxShadow: `0 0 8px ${GROUP_COLORS.experience}` }} />
            Réalisé chez {exp.entreprise}
          </button>
        ) : null;
      })()}
      {project.image && (
        <div ref={imageBox} className="relative mt-3 overflow-hidden rounded-[10px] border border-rim bg-void" style={{ aspectRatio: "16/10" }}>
          <Image src={project.image} alt={`${project.titre} — aperçu`} fill sizes="400px" className="object-contain" />
        </div>
      )}
      {count > 0 && (
        <button type="button" onClick={(event) => onGallery(event.currentTarget)} className="cta mt-3 w-full">
          Voir la galerie{count > 1 ? ` (${count} images)` : ""}
        </button>
      )}
      {project.description && <p className="mt-4">{project.description}</p>}
      <Section title="Technologies">
        <TechChips tech={project.tech} />
      </Section>
    </>
  );
}

function TechDetail({ node, related }: { node: NexusNode; related: NexusNode[] }) {
  const uses = related.filter((n) => n.group === "experience" || n.group === "project");
  return (
    <>
      {node.family && <p className="text-base font-medium text-ink">{FAMILY_LABELS[node.family]}</p>}
      <Section title={`Utilisée dans ${uses.length} ${uses.length > 1 ? "réalisations" : "réalisation"}`}>
        <ul className="space-y-1.5">
          {uses.map((n) => {
            const exp = experiences.find((e) => e.id === n.id);
            const project = projects.find((p) => p.id === n.id);
            const detail = exp ? exp.poste : project?.sousTitre;
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => selectNexus(n.id)}
                  className="flex w-full items-center gap-3 rounded-[10px] border border-transparent px-2.5 py-2 text-left transition-colors hover:border-rim hover:bg-white/[0.03]"
                >
                  <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: GROUP_COLORS[n.group], boxShadow: `0 0 10px ${GROUP_COLORS[n.group]}` }} />
                  <span className="min-w-0">
                    <span className="block text-ink">{n.label}</span>
                    {detail && <span className="block truncate text-xs text-faint">{GROUP_LABELS[n.group]} · {detail}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}

const SPECIALTIES = [
  { title: "Interfaces 3D", subtitle: "& animations", icon: "◇" },
  { title: "Front & back", subtitle: "modernes", icon: "</>" },
];

/** Panneau du noyau : reprend la présentation de l'ancien hero. */
function AboutDetail() {
  return (
    <>
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-dim">Portfolio • Next.js • Three.js • GSAP</p>
      <p className="mt-3 text-lg font-medium leading-snug text-ink">
        Ryan, développeur <span className="text-gradient">Full‑stack</span> qui aime les interfaces vivantes.
      </p>
      <p className="mt-3">Je conçois et développe des expériences web rapides, propres et animées.</p>
      <Section title="Spécialités">
        <ul className="grid grid-cols-2 gap-2">
          {SPECIALTIES.map((item) => (
            <li key={item.title} className="flex items-center gap-2.5 rounded-[10px] border border-rim bg-white/[0.02] p-2.5">
              <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-lg border border-accent/50 font-mono text-xs text-accent">
                {item.icon}
              </span>
              <span className="leading-tight">
                <span className="block text-[13px] font-medium text-ink">{item.title}</span>
                <span className="block text-[11px] text-dim">{item.subtitle}</span>
              </span>
            </li>
          ))}
        </ul>
      </Section>
      <p className="mt-4 text-xs text-dim">
        {experiences.length} expériences · {projects.length} projets · {countTechnologies()} technologies
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setContactOpen(true)} className="cta" data-section="contact">
          Me contacter
        </button>
        <a href="https://github.com/RyanElr" target="_blank" rel="noopener noreferrer" className="sbtn">GitHub</a>
        <a href="https://www.linkedin.com/in/ryanelr/" target="_blank" rel="noopener noreferrer" className="sbtn">LinkedIn</a>
      </div>
    </>
  );
}

/** Liste d'un groupe ouvert depuis le dock : chemin clavier vers chaque élément. */
function GroupDetail({ group }: { group: NexusGroup }) {
  const index = getNexusIndex();
  if (group === "experience") {
    return (
      <ul className="space-y-1.5">
        {experiences.map((exp) => (
          <li key={exp.id}>
            <NodeRow id={exp.id} label={exp.entreprise} detail={`${exp.poste} · ${formatDate(exp.debut)} → ${formatDate(exp.fin)}`} color={GROUP_COLORS.experience} />
          </li>
        ))}
      </ul>
    );
  }
  if (group === "project") {
    return (
      <ul className="space-y-1.5">
        {projects.map((p) => (
          <li key={p.id}>
            <NodeRow id={p.id} label={p.titre} detail={p.sousTitre} color={GROUP_COLORS.project} />
          </li>
        ))}
      </ul>
    );
  }
  if (group === "tech") {
    const techs = [...index.byId.values()].filter((n) => n.group === "tech");
    const families = (Object.keys(FAMILY_LABELS) as TechFamily[]).map((family) => ({
      family,
      items: techs.filter((n) => n.family === family).sort((a, b) => a.label.localeCompare(b.label, "fr")),
    }));
    return (
      <>
        {families.filter((f) => f.items.length).map(({ family, items }) => (
          <Section key={family} title={FAMILY_LABELS[family]}>
            <div className="flex flex-wrap gap-1.5">
              {items.map((n) => <NodeChip key={n.id} node={n} />)}
            </div>
          </Section>
        ))}
      </>
    );
  }
  return null;
}

function NodeRow({ id, label, detail, color }: { id: string; label: string; detail?: string; color: string }) {
  return (
    <button
      type="button"
      onClick={() => selectNexus(id)}
      className="flex min-h-10 w-full items-center gap-3 rounded-[10px] border border-transparent px-2.5 py-2 text-left transition-colors hover:border-rim hover:bg-white/[0.03]"
    >
      <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
      <span className="min-w-0">
        <span className="block text-ink">{label}</span>
        {detail && <span className="block truncate text-xs text-faint">{detail}</span>}
      </span>
    </button>
  );
}
