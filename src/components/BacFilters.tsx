"use client";

import { useEffect, useState } from "react";
import { FACETS, PRICE_BUCKETS, type FacetKey, type Filters } from "@/lib/bac-filters";
import { useT } from "@/lib/i18n";

type Props = {
  open: boolean;
  onClose: () => void;
  filters: Filters;
  counts: Record<FacetKey, Map<string, number>>;
  onToggle: (k: FacetKey, v: string) => void;
  onClear: () => void;
  label: (k: FacetKey, v: string) => string;
  analysed: number;
  total: number;
};

/** Panneau de filtres du bac, rangés par catégories comme sur Discogs (5 valeurs, puis « Afficher plus… »). */
export default function BacFilters({ open, onClose, filters, counts, onToggle, onClear, label, analysed, total }: Props) {
  const t = useT();
  const [more, setMore] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;

  const titles: Record<string, string> = {
    genre: t("Genre", "Genre"), style: t("Style", "Style"), format: t("Format", "Format"), desc: t("Description du format", "Format description"),
    year: t("Année", "Year"), price: t("Gamme de prix", "Price range"), cond: t("État", "Condition"),
  };
  function entries(k: FacetKey): [string, number][] {
    const list = [...counts[k].entries()];
    const sel = filters[k];
    for (const s of sel) if (!list.some(([v]) => v === s)) list.push([s, 0]);
    if (k === "price") return PRICE_BUCKETS.map((b) => [b, counts[k].get(b) ?? 0] as [string, number]).filter(([b, n]) => n > 0 || sel.includes(b));
    if (k === "year") return list.sort((a, b) => Number(b[0]) - Number(a[0]));
    return list.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  return (
    <div className="filters-backdrop" onClick={onClose}>
      <aside className="filters-sheet" role="dialog" aria-label={t("Filtres du bac", "Crate filters")} onClick={(e) => e.stopPropagation()}>
        <header className="filters-head">
          <h3>{t("Filtres", "Filters")}</h3>
          <div>
            {FACETS.some((k) => filters[k].length > 0) && <button className="btn-ghost" onClick={onClear}>{t("Tout effacer", "Clear all")}</button>}
            <button className="btn-ghost" onClick={onClose} aria-label={t("Fermer", "Close")}>✕</button>
          </div>
        </header>
        <p className="hint">
          {t(`Genre et style : lus sur ${analysed} disques sur ${total}, la liste se complète toute seule.`, `Genre and style: read from ${analysed} of ${total} records, the list fills in on its own.`)}
        </p>
        {FACETS.map((k) => {
          const list = entries(k);
          if (list.length === 0) return null;
          const shown = more[k] ? list.slice(0, 80) : list.slice(0, 5);
          return (
            <details key={k} className="filters-group" open={k === "genre" || k === "style" || k === "format"}>
              <summary>{titles[k]}{filters[k].length > 0 && <b className="filters-n">{filters[k].length}</b>}</summary>
              <ul>
                {shown.map(([v, n]) => (
                  <li key={v}>
                    <button className={filters[k].includes(v) ? "on" : ""} onClick={() => onToggle(k, v)} aria-pressed={filters[k].includes(v)}>
                      <span>{label(k, v)}</span>
                      <em>{n.toLocaleString()}</em>
                    </button>
                  </li>
                ))}
              </ul>
              {list.length > 5 && (
                <button className="filters-more" onClick={() => setMore((m) => ({ ...m, [k]: !m[k] }))}>
                  {more[k] ? t("Afficher moins", "Show less") : t("Afficher plus…", "Show more…")}
                </button>
              )}
            </details>
          );
        })}
      </aside>
    </div>
  );
}
