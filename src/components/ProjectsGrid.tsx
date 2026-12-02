"use client";

import Image from "next/image";

import getLogoSrc from "@/app/utils/fonction";
import ExperienceTilt from "@/components/ExperienceTilt";
import GsapReveal from "@/components/GsapReveal";
import { selectNexus, setNexusFocus } from "@/lib/nexusSignal";

export type Project = {
  id: string;
  titre: string;
  sousTitre?: string;
  description?: string;
  logo?: string;
  image?: string;
  images?: string[];
  tech?: string[];
};

export default function ProjectsGrid({ projects }: { projects: Project[] }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 auto-rows-fr">
      {projects.map((p, i) => (
        <GsapReveal key={p.id} delay={(i % 2) * 0.12} y={50} rotateX={-16} className="h-full">
          <ProjectTile project={p} />
        </GsapReveal>
      ))}
    </div>
  );
}

/** Tuile projet : un clic (ou Entrée / Espace) ouvre le panneau de détail et fait voler la caméra vers le nœud. */
function ProjectTile({ project }: { project: Project }) {
  const open = () => selectNexus(project.id);

  return (
    <ExperienceTilt maxX={6} maxY={8} lift={6} className="h-full" surfaceClassName="h-full rounded-[14px]">
      <article
        className="group glass glass-hover relative flex h-full cursor-pointer flex-col overflow-hidden bg-[rgba(6,10,24,0.92)]"
        role="button"
        tabIndex={0}
        aria-label={`Voir le détail du projet ${project.titre}`}
        onClick={open}
        onKeyDown={event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open();
          }
        }}
        onMouseEnter={() => setNexusFocus(project.id)}
        onMouseLeave={() => setNexusFocus(null)}
        onFocus={() => setNexusFocus(project.id)}
        onBlur={() => setNexusFocus(null)}
      >
        <div className="relative overflow-hidden bg-void/60" style={{ aspectRatio: "16/10" }}>
          {project.image ? (
            <Image
              src={getLogoSrc(project.image, "=w1600")}
              alt={project.titre}
              fill
              sizes="(max-width: 639px) calc(100vw - 42px), (max-width: 767px) calc((100vw - 68px) / 2), (max-width: 1215px) calc((100vw - 92px) / 2), 562px"
              className="object-contain object-center transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-faint">
              Aucune image
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-void/80 via-void/10 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
          {/* Filet lumineux à la couleur de la section */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-gradient-to-r from-transparent via-accent to-transparent transition-transform duration-500 group-hover:scale-x-100 motion-reduce:transition-none" />
        </div>

        <div className="flex flex-1 flex-col gap-2 border-t border-rim p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-semibold tracking-tight text-ink sm:text-lg">{project.titre}</h3>
              {project.sousTitre && <p className="mt-0.5 text-xs font-light text-dim sm:text-sm">{project.sousTitre}</p>}
            </div>
            <span
              aria-hidden="true"
              className="mt-1 flex h-8 w-8 flex-none items-center justify-center rounded-[10px] border border-rim text-dim transition-colors duration-300 group-hover:border-accent/60 group-hover:text-accent"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                <path d="M7 17 17 7M8 7h9v9" />
              </svg>
            </span>
          </div>
          {project.tech && project.tech.length > 0 && (
            <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
              {project.tech.slice(0, 5).map((t) => (
                <span key={t} className="pill text-[10.5px] text-dim">{t}</span>
              ))}
              {project.tech.length > 5 && (
                <span className="pill text-[10.5px] text-faint">+{project.tech.length - 5}</span>
              )}
            </div>
          )}
        </div>
      </article>
    </ExperienceTilt>
  );
}
