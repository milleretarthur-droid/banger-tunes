"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";

export type FilterGroup = {
  key: string;
  title: string;
  entries: [string, number][];
  selected: string[];
  defaultOpen?: boolean;
};

type Props = {
  open: boolean;
  onClose: () => void;
  groups: FilterGroup[];
  onToggle: (key: string, value: string) => void;
  onClear: () => void;
  label?: (key: string, value: string) => string;
  /** Petite phrase sous le titre (ex. avancement de l'analyse). */
  note?: string;
};

/** Panneau de filtres rangés par catégories comme sur Discogs (5 valeurs, puis « Afficher plus… ») : Digger, Radio, Explorer. */
export default function BacFilters({ open, onClose, groups, onToggle, onClear, label, note }: Props) {
  const t = useT();
  const [more, setMore] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;

  return (
    <div className="filters-backdrop" onClick={onClose}>
      <aside className="filters-sheet" role="dialog" aria-label={t("Filtres", "Filters")} onClick={(e) => e.stopPropagation()}>
        <header className="filters-head">
          <h3>{t("Filtres", "Filters")}</h3>
          <div>
            {groups.some((g) => g.selected.length > 0) && <button className="btn-ghost" onClick={onClear}>{t("Tout effacer", "Clear all")}</button>}
            <button className="btn-ghost" onClick={onClose} aria-label={t("Fermer", "Close")}>✕</button>
          </div>
        </header>
        {note && <p className="hint">{note}</p>}
        {groups.map((g) => {
          if (g.entries.length === 0) return null;
          const shown = more[g.key] ? g.entries.slice(0, 80) : g.entries.slice(0, 5);
          return (
            <details key={g.key} className="filters-group" open={g.defaultOpen}>
              <summary>{g.title}{g.selected.length > 0 && <b className="filters-n">{g.selected.length}</b>}</summary>
              <ul>
                {shown.map(([v, n]) => (
                  <li key={v}>
                    <button className={g.selected.includes(v) ? "on" : ""} onClick={() => onToggle(g.key, v)} aria-pressed={g.selected.includes(v)}>
                      <span>{label ? label(g.key, v) : v}</span>
                      <em>{n.toLocaleString()}</em>
                    </button>
                  </li>
                ))}
              </ul>
              {g.entries.length > 5 && (
                <button className="filters-more" onClick={() => setMore((m) => ({ ...m, [g.key]: !m[g.key] }))}>
                  {more[g.key] ? t("Afficher moins", "Show less") : t("Afficher plus…", "Show more…")}
                </button>
              )}
            </details>
          );
        })}
      </aside>
    </div>
  );
}
