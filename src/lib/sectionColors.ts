/**
 * Couleurs de section — SOURCE UNIQUE.
 * Utilisées par la scène 3D (couleur des nœuds) et par l'interface via des
 * variables CSS posées sur <html> (voir `sectionColorVars` dans app/layout.tsx) :
 *   --c-core, --c-experience, --c-project, --c-tech, --c-contact
 * Chaque section reçoit ensuite sa couleur dans --accent (attribut data-section).
 * Pour changer une couleur du site, il suffit de la modifier ici.
 */
export const SECTION_COLORS = {
  /** Accueil / noyau « Ryan ». */
  core: "#2DE2FF",
  /** Expériences. */
  experience: "#9D6BFF",
  /** Projets. */
  project: "#FF3FD8",
  /** Compétences / technologies. */
  tech: "#FFB547",
  /** Contact. */
  contact: "#34F5C5",
} as const;

export type SectionColorKey = keyof typeof SECTION_COLORS;

export type PageSection = "hero" | "experiences" | "projects" | "contact";

/** Couleur d'accent de chaque section de page. */
export const SECTION_ACCENT: Record<PageSection, string> = {
  hero: SECTION_COLORS.core,
  experiences: SECTION_COLORS.experience,
  projects: SECTION_COLORS.project,
  contact: SECTION_COLORS.contact,
};

/** Variables CSS à poser sur <html>. */
export function sectionColorVars(): Record<string, string> {
  return Object.fromEntries(Object.entries(SECTION_COLORS).map(([key, value]) => [`--c-${key}`, value]));
}
