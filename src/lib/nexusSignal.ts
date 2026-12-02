import { JOURNEY, getNexusIndex, type NexusGroup } from "@/lib/nexusGraph";

/**
 * Canal partagé entre l'interface et la scène 3D, sans re-rendu React inutile.
 * - `selected` : ce qui est ouvert dans le panneau : un nœud (« core », « exp-0 », « tech:react »…)
 *   ou un groupe entier (« group:experience », « group:project », « group:tech ») ;
 * - `focus` : nœud mis en avant sans ouvrir de panneau (option survolée dans la recherche) ;
 * - `hovered` : nœud sous le pointeur dans la scène ;
 * - `hidden` : groupes masqués depuis le dock ;
 * - `boost` : intensité de mouvement (0 → 1) qui accélère les impulsions ;
 * - `coreBurst` : instant de la dernière pulsation du noyau (envoi de message réussi) ;
 * - `recenter` : compteur incrémenté pour demander à la caméra de revenir au cadrage initial ;
 * - `contactOpen` / `toast` : modale de contact et message éphémère.
 */
export const nexusSignal = {
  selected: null as string | null,
  focus: null as string | null,
  hovered: null as string | null,
  hidden: new Set<NexusGroup>(),
  boost: 0,
  coreBurst: 0,
  recenter: 0,
  contactOpen: false,
  toast: null as { id: number; text: string } | null,
  /** Interface mesurée (px) : bas de la barre du haut, haut du dock, rectangle du panneau ouvert. */
  ui: { top: 120, dockTop: 10000, panel: null as { x: number; y: number; w: number; h: number } | null },
  /** Étape courante du voyage (index dans JOURNEY ; 0 = vue d'ensemble). */
  step: 0,
};

// Version incrémentée à chaque changement : permet à useSyncExternalStore de détecter les mises à jour.
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version++;
  listeners.forEach((listener) => listener());
};

export function onNexusChange(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getNexusVersion = () => version;
export const getSelected = () => nexusSignal.selected;

export function groupSelection(group: NexusGroup) {
  return `group:${group}`;
}

export function selectedGroup(): NexusGroup | null {
  const id = nexusSignal.selected;
  return id?.startsWith("group:") ? (id.slice(6) as NexusGroup) : null;
}

export function setNexusFocus(id: string | null) {
  if (nexusSignal.focus === id) return;
  nexusSignal.focus = id;
  emit();
}

export function setNexusHover(id: string | null) {
  if (nexusSignal.hovered === id) return;
  nexusSignal.hovered = id;
  emit();
}

export function setNexusBoost(value: number) {
  nexusSignal.boost = Math.max(0, Math.min(1, value));
}

/** Pulsation du noyau (et accélération des impulsions) pendant un court instant. */
export function burstCore() {
  nexusSignal.coreBurst = typeof performance !== "undefined" ? performance.now() : 0;
  setNexusBoost(1);
  window.setTimeout(() => setNexusBoost(0), 1400);
  emit();
}

// Élément qui avait le focus à l'ouverture du panneau : il le récupère à la fermeture.
let returnFocus: HTMLElement | null = null;

/** Ouvre (ou ferme avec `null`) le panneau de détail sur un nœud ou un groupe. */
export function selectNexus(id: string | null) {
  if (nexusSignal.selected === id) return;
  if (id && !nexusSignal.selected) {
    const active = typeof document !== "undefined" ? document.activeElement : null;
    returnFocus = active instanceof HTMLElement && active !== document.body ? active : null;
  }
  const closing = !id && nexusSignal.selected;
  nexusSignal.selected = id;
  // Le voyage suit la sélection : une expérience ou un projet devient l'étape courante,
  // une fermeture ramène à la vue d'ensemble, une techno ou un groupe ne change pas l'étape.
  const index = id ? JOURNEY.indexOf(id) : 0;
  if (index >= 0) nexusSignal.step = index;
  emit();
  if (closing && returnFocus) {
    const target = returnFocus;
    returnFocus = null;
    if (target.isConnected) target.focus({ preventScroll: true });
  }
}

/** Masque ou affiche un groupe (bouton œil du dock). */
export function toggleGroup(group: NexusGroup) {
  const hidden = new Set(nexusSignal.hidden);
  if (hidden.has(group)) hidden.delete(group);
  else hidden.add(group);
  nexusSignal.hidden = hidden;
  emit();
}

/** Ferme le panneau et ramène la caméra au cadrage initial. */
export function recenterNexus() {
  nexusSignal.recenter++;
  selectNexus(null);
  emit();
}

export function setContactOpen(open: boolean) {
  if (nexusSignal.contactOpen === open) return;
  nexusSignal.contactOpen = open;
  emit();
}

let toastId = 0;
export function showToast(text: string) {
  nexusSignal.toast = { id: ++toastId, text };
  emit();
  const id = toastId;
  window.setTimeout(() => {
    if (nexusSignal.toast?.id === id) {
      nexusSignal.toast = null;
      emit();
    }
  }, 3600);
}

/** Mesures de la barre du haut et du dock (ResizeObserver dans NexusApp). */
export function setUiFrame(top: number, dockTop: number) {
  if (nexusSignal.ui.top === top && nexusSignal.ui.dockTop === dockTop) return;
  nexusSignal.ui = { ...nexusSignal.ui, top, dockTop };
  emit();
}

/** Rectangle du panneau ouvert (non transformé), ou null quand il est fermé. */
export function setPanelRect(rect: { x: number; y: number; w: number; h: number } | null) {
  const prev = nexusSignal.ui.panel;
  if (prev === rect || (prev && rect && prev.x === rect.x && prev.y === rect.y && prev.w === rect.w && prev.h === rect.h)) return;
  nexusSignal.ui = { ...nexusSignal.ui, panel: rect };
  emit();
}

/**
 * Va à une étape du voyage. L'étape 0 ferme le panneau et recadre la vue d'ensemble ;
 * les autres ouvrent le panneau de l'étape (la caméra y vole). Renvoie false hors bornes.
 */
export function goStep(index: number) {
  if (index < 0 || index >= JOURNEY.length) return false;
  if (index === 0) {
    if (nexusSignal.selected === null && nexusSignal.step === 0) return false;
    recenterNexus();
    return true;
  }
  const id = JOURNEY[index];
  const group = getNexusIndex().byId.get(id)?.group;
  // Une étape dont le groupe est masqué redevient visible.
  if (group && nexusSignal.hidden.has(group)) toggleGroup(group);
  if (nexusSignal.selected === id) return false;
  selectNexus(id);
  return true;
}

/** Étape suivante (+1) ou précédente (-1). */
export function stepBy(direction: 1 | -1) {
  return goStep(nexusSignal.step + direction);
}
