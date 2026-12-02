"use client";

import { useEffect, useRef, useState } from "react";
import CookieIcon from "@/components/CookieIcon";
import { onOpenCookiePreferences, readConsent, saveConsent, useConsent } from "@/lib/consent";

const button =
  "rounded-[10px] px-4 py-2 text-xs font-medium transition-[color,border-color,box-shadow] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan";
// Accepter et refuser ont le même poids : aucun choix n'est mis en avant (recommandation CNIL).
const choice = `${button} border border-rim-hot bg-gradient-to-r from-cyan/[0.16] to-violet/[0.16] text-ink hover:shadow-[0_0_22px_-6px_rgba(45,226,255,0.6)]`;
const quiet = `${button} text-dim underline-offset-4 hover:text-ink hover:underline`;

export default function CookieConsent() {
  const consent = useConsent();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [easterEgg, setEasterEgg] = useState(false);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);

  const openPreferences = () => {
    setEasterEgg(consent?.easterEgg ?? false);
    setOpen(true);
  };
  // Le bouton « cookies » vit dans la barre d'outils : il ouvre les préférences par événement.
  useEffect(() => onOpenCookiePreferences(() => {
    setEasterEgg(readConsent()?.easterEgg ?? false);
    setOpen(true);
  }), []);

  const decide = (value: boolean) => {
    saveConsent(value);
    setOpen(false);
  };

  if (consent === undefined) return null;
  const pending = consent === null && !open;

  return (
    <>
      {pending ? (
        <section
          aria-label="Gestion des cookies"
          className="nx-cookie-banner glass-strong fixed inset-x-3 bottom-[88px] z-[60] mx-auto max-w-xl p-4 shadow-[0_20px_60px_#000c,0_0_40px_-10px_rgba(45,226,255,0.25)] md:bottom-[84px] md:left-24 md:right-24 sm:p-5 motion-safe:animate-[cookie-in_500ms_cubic-bezier(.2,.8,.2,1)]"
        >
          <div className="flex gap-3 sm:gap-4">
            <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[10px] border border-rim-hot bg-cyan/[0.08] text-cyan">
              <CookieIcon size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-gradient">Un cookie ?</h2>
              <p className="mt-1 text-xs font-light leading-relaxed text-dim">
                Aucun traceur publicitaire ni mesure d’audience ici. Un cookie nécessaire retient ton choix
                pendant 6 mois, et un cookie facultatif cache un petit easter egg.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" className={choice} onClick={() => decide(false)}>Tout refuser</button>
                <button type="button" className={choice} onClick={() => decide(true)}>Tout accepter</button>
                <button type="button" className={quiet} onClick={openPreferences}>Personnaliser</button>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        aria-labelledby="cookie-preferences-title"
        className="m-auto w-[min(100%-2rem,28rem)] rounded-[14px] border border-rim bg-[#060b18] p-0 text-ink shadow-[0_30px_80px_#000,0_0_50px_-10px_rgba(45,226,255,0.25)] backdrop:bg-[rgba(0,2,8,0.6)] backdrop:backdrop-blur-sm"
      >
        <div className="p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-rim-hot bg-cyan/[0.08] text-cyan">
              <CookieIcon size={20} />
            </span>
            <h2 id="cookie-preferences-title" className="text-base font-semibold text-gradient">Préférences cookies</h2>
          </div>

          <ul className="mt-4 space-y-3">
            <li className="rounded-[10px] border border-rim bg-white/[0.02] p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">Nécessaire</span>
                <span className="font-mono text-[10px] uppercase tracking-wide text-success">Toujours actif</span>
              </div>
              <p className="mt-1 text-xs font-light leading-relaxed text-dim">
                <code className="text-cyan">cookie_consent</code> mémorise ton choix pendant 6 mois.
              </p>
            </li>
            <li className="rounded-[10px] border border-rim bg-white/[0.02] p-3">
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <span className="text-sm font-medium">Easter egg</span>
                <input
                  type="checkbox"
                  checked={easterEgg}
                  onChange={(event) => setEasterEgg(event.target.checked)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="relative h-6 w-11 flex-shrink-0 rounded-full border border-rim bg-white/[0.06] transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-[18px] after:w-[18px] after:rounded-full after:bg-dim after:transition-transform peer-checked:border-rim-hot peer-checked:bg-gradient-to-r peer-checked:from-cyan/60 peer-checked:to-violet/60 peer-checked:after:translate-x-5 peer-checked:after:bg-ink peer-checked:after:shadow-[0_0_10px_var(--cyan)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan"
                />
              </label>
              <p className="mt-1 text-xs font-light leading-relaxed text-dim">
                <code className="text-magenta">easter_egg</code> contient un message caché pour les curieux. Durée : la session.
              </p>
            </li>
          </ul>

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" className={choice} onClick={() => decide(false)}>Tout refuser</button>
            <button type="button" className={choice} onClick={() => decide(easterEgg)}>Enregistrer</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
