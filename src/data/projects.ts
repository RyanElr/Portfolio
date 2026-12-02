import getLogoSrc from "../app/utils/fonction";
import rawProjects from "./projects.json";

const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? "";

export function cloudinaryUrl(
    filePath: string,
    options = "f_auto,q_auto,w_1600"
): string {
    return `https://res.cloudinary.com/${CLOUD_NAME}/image/upload/${options}/${filePath}`;
}

function isFullUrl(value: string): boolean {
    return value.startsWith("http://") || value.startsWith("https://");
}

/** Fichier du dossier `public/` (ex. « /img/projects/… ») : servi tel quel par next/image. */
function isLocalPath(value: string): boolean {
    return value.startsWith("/");
}

function resolveImage(value: string, options = "f_auto,q_auto,w_1600"): string {
    if (isLocalPath(value)) return value;
    if (isFullUrl(value)) return getLogoSrc(value, "=w1600");
    return cloudinaryUrl(value, options);
}

/* ── Types ────────────────────────────────────────────────────────────── */
export interface Project {
    id: string;
    titre: string;
    sousTitre: string;
    description: string;
    image: string;
    images: string[];
    tech: string[];
    /** Expérience pendant laquelle le projet a été réalisé (identifiant de experiences.json). */
    experience?: string;
}

interface RawProject {
    id: string;
    titre: string;
    sousTitre: string;
    description: string;
    image: string;
    images: string[];
    imageOptions?: string[];
    tech: string[];
    experience?: string;
}

/* ── Résolution des URLs ─────────────────────────────────────────────── */
const projects: Project[] = (rawProjects as RawProject[]).map((p) => ({
    ...p,
    image: resolveImage(p.image),
    images: p.images.map((img, i) => resolveImage(img, p.imageOptions?.[i])),
}));

export default projects;
