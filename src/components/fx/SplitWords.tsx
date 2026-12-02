import { Fragment } from "react";

export type WordSegment = { text: string; className?: string };

/**
 * Découpe un texte en mots masqués pour une apparition mot par mot.
 * Le texte complet reste lisible par les lecteurs d'écran ; les mots
 * animés (attribut `data-reveal`) sont masqués pour eux.
 */
export default function SplitWords({ segments }: { segments: WordSegment[] }) {
  const full = segments.map((s) => s.text).join(" ");
  return (
    <>
      <span className="sr-only">{full}</span>
      <span aria-hidden="true">
        {segments.map((segment, si) =>
          segment.text
            .split(" ")
            .filter(Boolean)
            .map((word, wi) => (
              <Fragment key={`${si}-${wi}`}>
                <span className="word-mask">
                  <span data-reveal="word" className={segment.className}>
                    {word}
                  </span>
                </span>{" "}
              </Fragment>
            )),
        )}
      </span>
    </>
  );
}
