"use client";

import { useEffect, useSyncExternalStore, type CSSProperties } from "react";
import { GROUP_COLORS, JOURNEY, getNexusIndex } from "@/lib/nexusGraph";
import { getNexusVersion, goStep, nexusSignal, onNexusChange, stepBy } from "@/lib/nexusSignal";

// Seuil de déclenchement (px cumulés) et pause qui marque la fin d'un geste.
const THRESHOLD = 70;
// Seuil après réarmement : seuls les évènements montants d'un nouveau geste y contribuent.
const REARMED_THRESHOLD = 40;
// Plus petit évènement retenu en mode réarmé (les paliers d'une fin de traîne n'y contribuent pas).
const REARMED_MIN = 4;
// Image précédente plus ancienne que ça (ms, et que 3 images moyennes) : la page était bloquée.
const BLOCKED_FRAME = 100;
// Intervalle maximal (ms) entre évènements d'une même série continue (pavé tactile, inertie).
const CONTINUOUS_GAP = 50;
const GESTURE_GAP = 180;
const FLIGHT_MS = 1400;
// Au-delà (px), un delta vient d'évènements regroupés pendant un blocage de la page, pas d'un cran.
const COALESCED = 300;
// Zones dont la molette fait défiler le contenu : pas de voyage.
const SCROLLABLE = ".nexus-panel, .nx-drop, dialog, [aria-modal='true'], .nx-cookie-banner";
// Cibles clavier où les flèches et Espace gardent leur rôle habituel.
const TYPING = "input, textarea, select, [contenteditable], [role='listbox'], [role='combobox'], dialog, [aria-modal='true']";

/**
 * Voyage au défilement : un geste de molette / pavé tactile = une étape (verrouillé pendant
 * le vol pour qu'un défilement inertiel ne saute pas plusieurs étapes) ; ↓ PageDown Espace
 * = suivant, ↑ PageUp = précédent, Début = vue d'ensemble.
 */
export function useJourneyInput() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let accumulated = 0;
    let locked = false;
    let lockedAt = 0;
    let lastEvent = 0;
    let lastGap = Infinity;
    let lastSize = 0;
    let smallest = Infinity;
    // Une vraie pause (pas un blocage de la page) a eu lieu depuis le dernier verrouillage.
    let pausedSinceLock = false;
    // Réarmé après un verrou : seule la phase montante d'un nouveau geste se cumule.
    let rearmed = false;
    // Battement d'images : s'il s'est arrêté juste avant un évènement, le fil principal était bloqué.
    // Durée moyenne récente d'une image : sur une machine lente (ou une scène lourde), des images
    // de 80 à 150 ms sont normales et ne signalent pas un blocage.
    let lastFrame = performance.now();
    let frameAvg = 16;
    let beat = 0;
    const tick = (time: number) => {
      const duration = time - lastFrame;
      if (duration > 0 && duration < 500) frameAvg = frameAvg * 0.9 + duration * 0.1;
      lastFrame = time;
      beat = requestAnimationFrame(tick);
    };
    beat = requestAnimationFrame(tick);

    const wheel = (event: WheelEvent) => {
      // Pincement du pavé tactile : zoom, géré par la scène.
      if (event.ctrlKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(SCROLLABLE)) return;
      const dy = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1);
      // Geste horizontal (dock qui défile sur mobile) : laissé au navigateur.
      if (Math.abs(event.deltaX) > Math.abs(dy)) return;
      event.preventDefault();
      const now = performance.now();
      const gap = now - lastEvent;
      const previousGap = lastGap;
      lastEvent = now;
      lastGap = gap;
      const size = Math.abs(dy);
      const previousSize = lastSize;
      lastSize = size;

      // Évènement « regroupé » : quand la page est bloquée (ramasse-miettes, décodage d'image…),
      // Chrome fusionne les évènements du geste en cours en un seul delta, livré après le blocage.
      // On le reconnaît à sa taille, ou à deux signes réunis : il suit une série continue
      // d'évènements rapprochés (jamais le cas d'un cran de souris, précédé d'un intervalle), et la
      // dernière image date de bien plus longtemps que d'habitude (et non d'un seuil fixe, qu'une
      // machine lente dépasserait en permanence). Ce n'est ni un cran ni une pause : il prolonge
      // le geste en cours, sans réarmer ni compter d'étape.
      const blocked =
        previousGap <= CONTINUOUS_GAP && now - lastFrame > Math.max(BLOCKED_FRAME, frameAvg * 3);
      if (event.deltaMode === 0 && (size > COALESCED || blocked)) {
        if (locked) return;
      }

      // Cran de souris : évènement discret (lignes, ou ≥ 40 px isolé, ou d'amplitude égale au
      // précédent après un court intervalle, lui-même précédé d'un intervalle : un geste de pavé
      // tactile est une suite d'évènements à ~16 ms, qui ne passe donc jamais ici). Un cran donne
      // une étape tout de suite, même pendant un vol (qui est alors reciblé).
      const notch =
        event.deltaMode !== 0 ||
        (size >= 40 && size <= COALESCED && !blocked &&
          (gap >= 600 || (gap >= 90 && previousGap >= 90 && size >= previousSize * 0.97)));
      if (notch) {
        stepBy(dy > 0 ? 1 : -1);
        locked = true;
        rearmed = false;
        pausedSinceLock = false;
        lockedAt = now;
        smallest = size;
        accumulated = 0;
        return;
      }

      if (locked) {
        // Une traîne inertielle décroît : on reste verrouillé tant que l'amplitude ne remonte pas.
        const flightDone = now - lockedAt > (reduced.matches ? 250 : FLIGHT_MS);
        // Un trou dans la série peut être une vraie pause (fin du geste) ou un blocage de la page,
        // pendant lequel Chrome fusionne les évènements du geste en un seul delta. On les distingue
        // par le débit ramené à 16 ms : un delta fusionné garde le débit du geste en cours, alors
        // qu'un nouveau geste après une pause démarre avec un débit faible.
        // Débit comparé à débit (et non à une amplitude brute) : le résultat ne dépend pas de la
        // cadence des évènements (16 ms à 60 i/s, ~30 ms quand la page ralentit).
        const rate = (size * 16) / Math.max(gap, 16);
        const previousRate = Number.isFinite(previousGap) ? (previousSize * 16) / Math.max(previousGap, 16) : 0;
        const flowing = rate >= Math.max(previousRate * 0.5, 0.5);
        if (gap > GESTURE_GAP && !flowing) pausedSinceLock = true;
        const resume =
          // Après une vraie pause : nouveau geste (vol fini, ou amplitude qui remonte).
          (pausedSinceLock && (flightDone || size > smallest * 1.2)) ||
          // Sans pause, vol fini : un nouveau geste nettement plus fort enchaîne sur la traîne.
          (flightDone && gap <= GESTURE_GAP && size > Math.max(smallest * 2.5, 12));
        if (!resume) {
          // Seuls les évènements de la série continue fixent l'amplitude de référence.
          if (gap <= GESTURE_GAP) smallest = Math.min(smallest, size);
          return;
        }
        locked = false;
        pausedSinceLock = false;
        accumulated = 0;
        // Après un verrou, seule la phase montante d'un nouveau geste compte (voir plus bas).
        rearmed = true;
        // L'évènement qui franchit la pause ne compte pas : seul le nouveau geste se cumule, ce
        // qui neutralise aussi un delta fusionné mal classé en fin de traîne.
        if (gap > GESTURE_GAP) return;
      }
      // (Un delta fusionné prolonge le geste : son long intervalle ne remet pas le cumul à zéro.)
      if ((gap > GESTURE_GAP && !blocked) || Math.sign(dy) !== Math.sign(accumulated)) accumulated = 0;
      // Réarmé après un verrou : un nouveau geste commence par monter, alors qu'une traîne
      // inertielle (même mal classée) ne fait que décroître. On ne cumule donc que les évènements
      // qui ne décroissent pas, avec un seuil plus bas puisque la traîne n'y contribue plus.
      if (rearmed && (size < REARMED_MIN || size < previousSize * 0.95)) return;
      accumulated += dy;
      if (Math.abs(accumulated) >= (rearmed ? REARMED_THRESHOLD : THRESHOLD)) {
        stepBy(accumulated > 0 ? 1 : -1);
        locked = true;
        rearmed = false;
        pausedSinceLock = false;
        lockedAt = now;
        smallest = size;
        accumulated = 0;
      }
    };

    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(TYPING) || document.querySelector("dialog[open], [aria-modal='true']")) return;
      let direction: 1 | -1 | 0 = 0;
      if (event.key === "ArrowDown" || event.key === "PageDown") direction = 1;
      else if (event.key === "ArrowUp" || event.key === "PageUp") direction = -1;
      else if (event.key === " " && !target?.closest("button, a, summary")) direction = event.shiftKey ? -1 : 1;
      else if (event.key === "Home") {
        event.preventDefault();
        goStep(0);
        return;
      }
      if (!direction) return;
      // Focus dans le panneau : on fait d'abord défiler son contenu s'il le peut encore dans ce sens.
      const content = target?.closest(".nexus-panel") ? document.querySelector<HTMLElement>(".nexus-panel [data-panel-content]") : null;
      if (content) {
        const room = direction > 0 ? content.scrollHeight - content.clientHeight - content.scrollTop : content.scrollTop;
        if (room > 1) {
          event.preventDefault();
          const amount = event.key.startsWith("Arrow") ? 64 : content.clientHeight * 0.85;
          content.scrollBy({ top: direction * amount, behavior: reduced.matches ? "auto" : "smooth" });
          return;
        }
      }
      // Touche maintenue : pas de voyage en rafale.
      if (event.repeat) return;
      event.preventDefault();
      stepBy(direction);
    };

    window.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(beat);
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key);
    };
  }, []);
}

export function stepLabel(index: number) {
  return `${String(index).padStart(2, "0")} / ${String(JOURNEY.length - 1).padStart(2, "0")}`;
}

/** Indicateur de progression du voyage : bord droit (ordinateur) ou au-dessus du dock (mobile). */
export default function NexusJourney() {
  useSyncExternalStore(onNexusChange, getNexusVersion, () => 0);
  const index = getNexusIndex();
  const current = nexusSignal.step;
  const panelOpen = nexusSignal.selected !== null;

  return (
    <nav className="nx-journey" aria-label="Voyage : étapes" data-panel={panelOpen || undefined}>
      {/* Ordinateur : une pastille cliquable par étape. */}
      <ol>
        {JOURNEY.map((id, i) => {
          const node = index.byId.get(id);
          const label = i === 0 ? "Vue d'ensemble" : node?.label ?? id;
          const color = GROUP_COLORS[node?.group ?? "core"];
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => goStep(i)}
                aria-current={i === current ? "step" : undefined}
                aria-label={`Étape ${i} sur ${JOURNEY.length - 1} : ${label}`}
                title={label}
                style={{ "--step": color } as CSSProperties}
              >
                <span aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
      {/* Mobile : précédent / progression / suivant. */}
      <div className="glass nx-journey-compact">
        <button type="button" onClick={() => stepBy(-1)} disabled={current === 0} aria-label="Étape précédente">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <span
          className="nx-journey-dots"
          role="img"
          aria-label={`Étape ${current} sur ${JOURNEY.length - 1} : ${current === 0 ? "Vue d'ensemble" : index.byId.get(JOURNEY[current])?.label ?? ""}`}
        >
          {JOURNEY.map((id, i) => (
            <span key={id} data-on={i === current || undefined} style={{ "--step": GROUP_COLORS[index.byId.get(id)?.group ?? "core"] } as CSSProperties} />
          ))}
        </span>
        <button type="button" onClick={() => stepBy(1)} disabled={current === JOURNEY.length - 1} aria-label="Étape suivante">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
        </button>
      </div>
    </nav>
  );
}
