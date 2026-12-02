"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import experiences from "@/data/experiences.json";
import projects from "@/data/projects.json";
import { FAMILY_LABELS, GROUP_COLORS, GROUP_LABELS, getNexusIndex, type NexusGroup } from "@/lib/nexusGraph";
import { selectNexus, setNexusFocus } from "@/lib/nexusSignal";

type Item = { id: string; label: string; group: NexusGroup; detail: string; haystack: string };

const norm = (value: string) => value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function buildItems(): Item[] {
  return [...getNexusIndex().byId.values()].map((n) => {
    const detail =
      n.group === "core" ? "À propos" :
      n.group === "experience" ? experiences.find((e) => e.id === n.id)?.poste ?? GROUP_LABELS.experience :
      n.group === "project" ? projects.find((p) => p.id === n.id)?.sousTitre ?? GROUP_LABELS.project :
      n.family ? FAMILY_LABELS[n.family] : GROUP_LABELS.tech;
    return { id: n.id, label: n.label, group: n.group, detail, haystack: norm(`${n.label} ${detail}`) };
  });
}

/**
 * Recherche (combobox ARIA) : trouve une expérience, un projet ou une techno.
 * Flèches pour naviguer, Entrée pour ouvrir (la caméra vole vers le nœud), Échap pour vider.
 * Raccourci « / » pour y placer le focus.
 */
export default function NexusSearch() {
  const items = useMemo(buildItems, []);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const results = useMemo(() => {
    const q = norm(query.trim());
    if (!q) return [];
    return items
      .filter((item) => item.haystack.includes(q))
      .sort((a, b) => Number(norm(b.label).startsWith(q)) - Number(norm(a.label).startsWith(q)) || a.label.localeCompare(b.label, "fr"))
      .slice(0, 8);
  }, [items, query]);
  const open = query.trim().length > 0;
  const current = results[Math.min(active, results.length - 1)];

  // L'option active est mise en avant dans la scène.
  useEffect(() => {
    setNexusFocus(open && current ? current.id : null);
  }, [open, current]);

  // « / » place le focus dans la recherche.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (event.key === "/" && !typing) {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const pick = (id: string) => {
    setQuery("");
    setActive(0);
    setNexusFocus(null);
    selectNexus(id);
  };

  return (
    <div className="nx-search" role="search">
      <div className="glass nx-field">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m20 20-4.2-4.2" />
        </svg>
        <input
          ref={input}
          type="search"
          value={query}
          placeholder="Rechercher un projet, une techno…"
          aria-keyshortcuts="/"
          aria-label="Rechercher une expérience, un projet ou une technologie"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && current ? `${listId}-${current.id}` : undefined}
          onChange={(event) => { setQuery(event.target.value); setActive(0); }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") { event.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
            else if (event.key === "ArrowUp") { event.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
            else if (event.key === "Enter" && current) { event.preventDefault(); pick(current.id); }
            else if (event.key === "Escape" && query) { event.preventDefault(); event.stopPropagation(); setQuery(""); }
          }}
          onBlur={() => setNexusFocus(null)}
        />
      </div>
      {open && (
        <ul id={listId} role="listbox" aria-label="Résultats" className="glass-strong nx-drop">
          {results.length ? (
            results.map((item, i) => (
              <li
                key={item.id}
                id={`${listId}-${item.id}`}
                role="option"
                aria-selected={item === current}
                data-on={item === current || undefined}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(item.id)}
                style={{ "--dot": GROUP_COLORS[item.group] } as CSSProperties}
              >
                <span className="nx-dot" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                <span className="nx-g">{item.detail}</span>
              </li>
            ))
          ) : (
            <li className="nx-none" role="option" aria-selected={false} aria-disabled="true">Aucun résultat.</li>
          )}
        </ul>
      )}
    </div>
  );
}
