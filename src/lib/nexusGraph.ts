import experiences from "@/data/experiences.json";
import projects from "@/data/projects.json";
import { SECTION_COLORS } from "@/lib/sectionColors";

/* ══════════════════════════════════════════════════════════════════════════
   Graphe de la constellation : un noyau (Ryan), les expériences, les projets
   et les technologies qu'ils utilisent, tous tirés des données du site.
   Une seule disposition stable : seule la caméra change selon la section.
══════════════════════════════════════════════════════════════════════════ */

export type NexusGroup = "core" | "experience" | "project" | "tech";
/** Famille d'une technologie : ne change que la forme du polyèdre (la couleur reste celle des technos). */
export type TechFamily = "front" | "back" | "security" | "devops";

export type NexusNode = {
  id: string;
  label: string;
  group: NexusGroup;
  family?: TechFamily;
  degree: number;
};

export type NexusGraph = {
  nodes: NexusNode[];
  links: [number, number][];
  /** Lien « fort » (projet réalisé pendant une expérience), plus marqué dans la scène. */
  strong: boolean[];
  techTotal: number;
};

export const GROUP_COLORS: Record<NexusGroup, string> = {
  core: SECTION_COLORS.core,
  experience: SECTION_COLORS.experience,
  project: SECTION_COLORS.project,
  tech: SECTION_COLORS.tech,
};

export const GROUP_LABELS: Record<NexusGroup, string> = {
  core: "Noyau",
  experience: "Expérience",
  project: "Projet",
  tech: "Technologie",
};

export const FAMILY_LABELS: Record<TechFamily, string> = {
  front: "Front-end",
  back: "Back-end & données",
  security: "Sécurité",
  devops: "Cloud & DevOps",
};

const ALIASES: Record<string, string> = { tailwindcss: "tailwind" };
const DISPLAY: Record<string, string> = { tailwind: "Tailwind CSS", mongodb: "MongoDB" };

const SECURITY = new Set([
  "mfa", "owasp", "sast", "pentest", "oauth2/jwt", "securiteweb", "cybersecurite",
  "testsdintrusion", "durcissementserveur", "rgpd",
]);
const DEVOPS = new Set(["docker", "ci/cd", "githubactions", "aws", "awss3", "cloudinary", "postman"]);
const BACK = new Set(["nodejs", "mongodb", "graphql", "php", "sql", "mysql", "django", "python", "express", "api", "ejs"]);

export function techKey(label: string) {
  const key = label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9/+#]/g, "");
  return ALIASES[key] ?? key;
}

/** Identifiant du nœud d'une technologie à partir de son libellé. */
export function techId(label: string) {
  return `tech:${techKey(label)}`;
}

function techFamily(key: string): TechFamily {
  if (SECURITY.has(key)) return "security";
  if (DEVOPS.has(key)) return "devops";
  if (BACK.has(key)) return "back";
  return "front";
}

type Source = { id: string; label: string; group: "experience" | "project"; tech: string[]; experience?: string };

/** Expérience pendant laquelle un projet a été réalisé (champ optionnel de projects.json). */
export function projectExperience(project: (typeof projects)[number]): string | undefined {
  return (project as { experience?: string }).experience;
}

const SOURCES: Source[] = [
  ...experiences.map((e) => ({ id: e.id, label: e.entreprise, group: "experience" as const, tech: e.tech })),
  ...projects.map((p) => ({ id: p.id, label: p.titre, group: "project" as const, tech: p.tech, experience: projectExperience(p) })),
];

/** Nombre de technologies distinctes citées dans les expériences et projets. */
export function countTechnologies() {
  return new Set(SOURCES.flatMap((s) => s.tech.map(techKey))).size;
}

/**
 * Construit le graphe. `maxTech` limite le nombre de technologies (les plus
 * citées d'abord) pour alléger la scène sur petit écran.
 */
export function buildNexusGraph(maxTech = Infinity): NexusGraph {
  const tech = new Map<string, { label: string; sources: Set<number> }>();
  SOURCES.forEach((source, si) => {
    for (const raw of source.tech) {
      const key = techKey(raw);
      if (!key) continue;
      const entry = tech.get(key) ?? { label: DISPLAY[key] ?? raw, sources: new Set<number>() };
      entry.sources.add(si);
      tech.set(key, entry);
    }
  });

  const kept = [...tech.entries()]
    .sort((a, b) => b[1].sources.size - a[1].sources.size || a[1].label.localeCompare(b[1].label, "fr"))
    .slice(0, maxTech);

  const nodes: NexusNode[] = [{ id: "core", label: "Ryan", group: "core", degree: 0 }];
  const sourceIndex = SOURCES.map((s) => {
    nodes.push({ id: s.id, label: s.label, group: s.group, degree: 0 });
    return nodes.length - 1;
  });
  const links: [number, number][] = [];
  const strong: boolean[] = [];
  const link = (a: number, b: number, isStrong = false) => {
    links.push([a, b]);
    strong.push(isStrong);
    nodes[a].degree++;
    nodes[b].degree++;
  };

  sourceIndex.forEach((index) => link(0, index));
  // Le parcours professionnel relie les expériences dans l'ordre.
  const careerPath = sourceIndex.filter((_, i) => SOURCES[i].group === "experience");
  for (let i = 1; i < careerPath.length; i++) link(careerPath[i - 1], careerPath[i]);
  // Projet réalisé pendant une expérience : lien direct, en plus des liens par technologie.
  SOURCES.forEach((source, si) => {
    if (source.group !== "project" || !source.experience) return;
    const at = SOURCES.findIndex((other) => other.group === "experience" && other.id === source.experience);
    if (at >= 0) link(sourceIndex[at], sourceIndex[si], true);
  });

  for (const [key, entry] of kept) {
    nodes.push({ id: `tech:${key}`, label: entry.label, group: "tech", family: techFamily(key), degree: 0 });
    const index = nodes.length - 1;
    entry.sources.forEach((si) => link(sourceIndex[si], index));
  }

  return { nodes, links, strong, techTotal: tech.size };
}

/* ── Index complet pour le panneau de détail ─────────────────────────── */

export type NexusIndex = {
  byId: Map<string, NexusNode>;
  neighbors: Map<string, NexusNode[]>;
};

let index: NexusIndex | null = null;

/** Graphe complet (toutes les technologies) avec voisinage, calculé une seule fois. */
export function getNexusIndex(): NexusIndex {
  if (index) return index;
  const graph = buildNexusGraph();
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const neighbors = new Map<string, NexusNode[]>(graph.nodes.map((n) => [n.id, []]));
  for (const [a, b] of graph.links) {
    neighbors.get(graph.nodes[a].id)?.push(graph.nodes[b]);
    neighbors.get(graph.nodes[b].id)?.push(graph.nodes[a]);
  }
  index = { byId, neighbors };
  return index;
}

/* ── Disposition unique : constellation autour du noyau ──────────────── */

export type NexusLayout = {
  positions: Float32Array;
  /** Centre de chaque groupe, visé par la caméra quand sa section est active. */
  centers: Record<NexusGroup, [number, number, number]>;
  radius: number;
};

// Générateur pseudo-aléatoire déterministe : même constellation à chaque visite.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeLayout(graph: NexusGraph, targetRadius = 46): NexusLayout {
  const { nodes, links } = graph;
  const N = nodes.length;
  const rand = mulberry32(20261201);
  const P = new Float32Array(N * 3);
  const F = new Float32Array(N * 3);

  // Départ : hubs sur une sphère de Fibonacci, technologies près de leurs hubs.
  const hubs = nodes.map((n, i) => (n.group === "experience" || n.group === "project" ? i : -1)).filter((i) => i >= 0);
  hubs.forEach((hub, k) => {
    const y = 1 - ((k + 0.5) / hubs.length) * 2;
    const rr = Math.sqrt(1 - y * y);
    const th = k * 2.39996;
    P[hub * 3] = Math.cos(th) * rr * 28;
    P[hub * 3 + 1] = y * 16;
    P[hub * 3 + 2] = Math.sin(th) * rr * 28;
  });
  nodes.forEach((n, i) => {
    if (n.group !== "tech") return;
    let x = 0, y = 0, z = 0, c = 0;
    for (const [a, b] of links) {
      const other = a === i ? b : b === i ? a : -1;
      if (other < 0) continue;
      x += P[other * 3]; y += P[other * 3 + 1]; z += P[other * 3 + 2]; c++;
    }
    c = Math.max(1, c);
    P[i * 3] = (x / c) * 1.4 + (rand() - 0.5) * 14;
    P[i * 3 + 1] = (y / c) * 1.4 + (rand() - 0.5) * 14;
    P[i * 3 + 2] = (z / c) * 1.4 + (rand() - 0.5) * 14;
  });

  // Simulation de forces courte (N < 60) : répulsion, ressorts, rappel au centre.
  const iterations = 300;
  for (let it = 0; it < iterations; it++) {
    const alpha = 1 - it / iterations;
    F.fill(0);
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const dx = P[i * 3] - P[j * 3], dy = P[i * 3 + 1] - P[j * 3 + 1], dz = P[i * 3 + 2] - P[j * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz + 0.01;
        if (d2 > 4900) continue;
        const f = 160 / d2;
        F[i * 3] += dx * f; F[i * 3 + 1] += dy * f; F[i * 3 + 2] += dz * f;
        F[j * 3] -= dx * f; F[j * 3 + 1] -= dy * f; F[j * 3 + 2] -= dz * f;
      }
    }
    for (const [a, b] of links) {
      const dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.001;
      const rest = nodes[a].group === "core" || nodes[b].group === "core" ? 24 : 12;
      const k = ((d - rest) * 0.04) / d;
      F[a * 3] += dx * k; F[a * 3 + 1] += dy * k; F[a * 3 + 2] += dz * k;
      F[b * 3] -= dx * k; F[b * 3 + 1] -= dy * k; F[b * 3 + 2] -= dz * k;
    }
    for (let i = 0; i < N; i++) {
      for (let a = 0; a < 3; a++) {
        F[i * 3 + a] -= P[i * 3 + a] * 0.012;
        P[i * 3 + a] += Math.max(-3, Math.min(3, F[i * 3 + a] * alpha * 0.6));
      }
    }
    // Le noyau reste au centre.
    P[0] = P[1] = P[2] = 0;
  }

  // Mise à l'échelle et léger aplatissement vertical (plus lisible en 16:9).
  let maxR = 1;
  for (let i = 0; i < N; i++) maxR = Math.max(maxR, Math.hypot(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
  const scale = targetRadius / maxR;
  for (let i = 0; i < N; i++) {
    P[i * 3] *= scale;
    P[i * 3 + 1] *= scale * 0.72;
    P[i * 3 + 2] *= scale;
  }

  const centers = { core: [0, 0, 0], experience: [0, 0, 0], project: [0, 0, 0], tech: [0, 0, 0] } as Record<NexusGroup, [number, number, number]>;
  const counts: Record<NexusGroup, number> = { core: 0, experience: 0, project: 0, tech: 0 };
  nodes.forEach((n, i) => {
    const c = centers[n.group];
    c[0] += P[i * 3]; c[1] += P[i * 3 + 1]; c[2] += P[i * 3 + 2];
    counts[n.group]++;
  });
  (Object.keys(centers) as NexusGroup[]).forEach((g) => {
    const n = Math.max(1, counts[g]);
    centers[g] = [centers[g][0] / n, centers[g][1] / n, centers[g][2] / n];
  });

  return { positions: P, centers, radius: targetRadius };
}

/* ── Voyage au défilement ─────────────────────────────────────────────── */

/**
 * Étapes du voyage : vue d'ensemble (noyau) en 0, puis les expériences de la plus
 * récente à la plus ancienne, chacune suivie de ses projets, puis les projets
 * sans expérience. Les technologies ne sont pas des étapes.
 */
export const JOURNEY: readonly string[] = [
  "core",
  // Chaque expérience, suivie immédiatement des projets réalisés pendant celle-ci…
  ...[...experiences]
    .sort((a, b) => b.debut.localeCompare(a.debut))
    .flatMap((e) => [e.id, ...projects.filter((p) => projectExperience(p) === e.id).map((p) => p.id)]),
  // … puis les projets sans expérience associée.
  ...projects.filter((p) => !projectExperience(p)).map((p) => p.id),
];
