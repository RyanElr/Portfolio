"use client";

import { selectNexus } from "@/lib/nexusSignal";

export type Experience = {
  id: string;
  poste: string;
  entreprise: string;
  logo?: string;
  debut: string;
  fin: string;
  missions: string[];
  tech: string[];
};

export default function ExperienceCard({ exp }: { exp: Experience }) {
  return (
    // Un clic (ou Entrée / Espace) ouvre le panneau de détail et fait voler la caméra vers le nœud.
    <article
      className="experience-card group cursor-pointer"
      role="button"
      tabIndex={0}
      aria-label={`Voir le détail : ${exp.poste} chez ${exp.entreprise}`}
      onClick={() => {
        // Pas d'ouverture si l'utilisateur sélectionne du texte dans la carte.
        if (window.getSelection()?.toString()) return;
        selectNexus(exp.id);
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectNexus(exp.id);
        }
      }}
    >
      <div className="experience-card-face" aria-hidden="true" />

      <div className="experience-card-content p-5 sm:p-6">
        <div className="experience-depth-high">
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill pill-hot text-[10px] font-medium uppercase tracking-[0.18em] text-accent">
              <span className="led" aria-hidden="true" />
              {exp.entreprise}
            </span>
            <span className="font-mono text-[10px] text-faint">
              {formatDate(exp.debut)} → {formatDate(exp.fin)}
            </span>
          </div>
          <div className="mt-3 flex items-start justify-between gap-3">
            <h3 className="text-lg font-semibold tracking-tight text-ink sm:text-xl">{exp.poste}</h3>
            <span
              aria-hidden="true"
              className="flex h-8 w-8 flex-none items-center justify-center rounded-[10px] border border-rim text-dim transition-colors duration-300 group-hover:border-accent/60 group-hover:text-accent"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                <path d="M7 17 17 7M8 7h9v9" />
              </svg>
            </span>
          </div>
        </div>

        <ul className="experience-depth-low mt-4 space-y-2">
          {exp.missions.map((m, i) => (
            <li key={i} className="flex items-start gap-2.5 text-sm font-light leading-relaxed text-[#CFE0F2]">
              <span className="mt-[0.55rem] h-1 w-1 flex-shrink-0 rounded-full bg-accent shadow-[0_0_8px_var(--accent)]" aria-hidden="true" />
              {m}
            </li>
          ))}
        </ul>

        <div className="experience-depth-mid mt-4 flex flex-wrap gap-1.5">
          {exp.tech.map((t) => (
            <span
              key={t}
              className="pill cursor-default text-[11px] text-dim transition-colors duration-200 hover:border-accent/50 hover:text-ink"
            >
              {t}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}

export function formatDate(value: string) {
  if (!value) return "";
  if (value.toLowerCase() === "aujourd'hui") return "Aujourd'hui";
  const [y, m] = value.split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("fr-FR", {
    year: "numeric",
    month: "short",
  });
}
