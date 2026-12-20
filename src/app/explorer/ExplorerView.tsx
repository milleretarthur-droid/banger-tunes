"use client";

import { BellIcon, FilterIcon } from "@/components/Icons";
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { LiveCard } from "@/components/LiveCard";
import Link from "next/link";
import { DURATION_BUCKETS, formatDuration, isAuto, mixTypeLabel } from "@/lib/mixes";
import type { LiveWithDj, MixWithDj } from "@/lib/types";
import { useLang, useT } from "@/lib/i18n";
import BacFilters, { type FilterGroup } from "@/components/BacFilters";

const LiveMap = dynamic(() => import("./LiveMap"), {
  ssr: false,
  loading: () => <div className="map-box map-loading">…</div>,
});

type Entry = { k: "live"; l: LiveWithDj } | { k: "mix"; m: MixWithDj };
type FacetKey = "type" | "style" | "duration" | "creator" | "city";
const FACETS: FacetKey[] = ["type", "style", "duration", "creator", "city"];

const norm = (v: string | null | undefined) =>
  (v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const RANK = { en_cours: 0, a_venir: 1, termine: 2 } as const;
const tokens = (v: string | null | undefined) => (v ?? "").split(/[·,/;]/).map((x) => x.trim()).filter(Boolean);

/** Les valeurs de chaque catégorie de filtre pour un live ou un mix. */
function facetValues(e: Entry): Record<FacetKey, string[]> {
  if (e.k === "live") {
    const l = e.l;
    return { type: [l.status === "termine" ? "replay" : l.status], style: tokens(l.dj?.genre), duration: [], creator: l.dj?.kind ? [l.dj.kind] : [], city: l.dj?.city?.trim() ? [l.dj.city.trim()] : [] };
  }
  const m = e.m;
  const bucket = DURATION_BUCKETS.find((b) => m.duration_minutes != null && m.duration_minutes >= b.min && m.duration_minutes <= b.max);
  return {
    type: [isAuto(m) ? "auto" : "mix"],
    style: [...new Set([...tokens(m.style), ...tokens(m.dj?.genre)])],
    duration: bucket ? [bucket.id] : [],
    creator: m.dj?.kind ? [m.dj.kind] : [],
    city: m.dj?.city?.trim() ? [m.dj.city.trim()] : [],
  };
}

const hasAny = (values: string[], wanted: string[]) => wanted.some((w) => values.some((v) => norm(v) === norm(w)));
type Sel = Record<FacetKey, string[]>;
const emptySel = (): Sel => ({ type: [], style: [], duration: [], creator: [], city: [] });

function matches(e: Entry, sel: Sel, needle: string, except?: FacetKey): boolean {
  const fv = facetValues(e);
  for (const k of FACETS) if (k !== except && sel[k].length > 0 && !hasAny(fv[k], sel[k])) return false;
  if (!needle) return true;
  const hay = e.k === "live" ? [e.l.title, e.l.dj?.name, e.l.dj?.genre, e.l.dj?.city] : [e.m.title, e.m.dj?.name, e.m.style, e.m.dj?.genre, e.m.dj?.city];
  return hay.some((v) => norm(v).includes(needle));
}

export default function ExplorerView({ lives, mixes = [], initialTypes = [] }: { lives: LiveWithDj[]; mixes?: MixWithDj[]; initialTypes?: string[] }) {
  const lang = useLang();
  const t = useT();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Sel>({ ...emptySel(), type: initialTypes });
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"liste" | "carte">("liste");

  // Clic sur Lives / Replays / Mix du menu alors qu'on est déjà sur l'Explorer : on remet les filtres sur ce type.
  useEffect(() => {
    const onPreset = (e: Event) => {
      setSel({ ...emptySel(), type: (e as CustomEvent<string[]>).detail ?? [] });
      setQ("");
      setView("liste");
    };
    window.addEventListener("bt:explorer-preset", onPreset);
    return () => window.removeEventListener("bt:explorer-preset", onPreset);
  }, []);

  const needle = norm(q.trim());
  const entries = useMemo<Entry[]>(() => [...lives.map((l) => ({ k: "live", l }) as Entry), ...mixes.map((m) => ({ k: "mix", m }) as Entry)], [lives, mixes]);

  const filtered = useMemo(
    () =>
      entries
        .filter((e): e is { k: "live"; l: LiveWithDj } => e.k === "live" && matches(e, sel, needle))
        .map((e) => e.l)
        .sort((a, b) => {
          if (RANK[a.status] !== RANK[b.status]) return RANK[a.status] - RANK[b.status];
          if (a.status === "a_venir") return (a.scheduled_at ?? "9999").localeCompare(b.scheduled_at ?? "9999");
          return b.created_at.localeCompare(a.created_at);
        }),
    [entries, sel, needle],
  );
  const filteredMixes = useMemo(() => entries.filter((e): e is { k: "mix"; m: MixWithDj } => e.k === "mix" && matches(e, sel, needle)).map((e) => e.m), [entries, sel, needle]);

  // Nombre de résultats par valeur, pour chaque catégorie, en tenant compte des autres filtres.
  const counts = useMemo(() => {
    const out = Object.fromEntries(FACETS.map((k) => [k, new Map<string, number>()])) as Record<FacetKey, Map<string, number>>;
    for (const e of entries) {
      const fv = facetValues(e);
      for (const k of FACETS) {
        if (!matches(e, sel, needle, k)) continue;
        for (const v of fv[k]) out[k].set(v, (out[k].get(v) ?? 0) + 1);
      }
    }
    return out;
  }, [entries, sel, needle]);

  const typeLabels: Record<string, string> = { en_cours: t("En direct", "Live"), a_venir: t("À venir", "Coming up"), replay: "Replay", mix: "Mix", auto: t("Mix automatique", "Auto mix") };
  const label = (k: string, v: string) =>
    k === "type" ? typeLabels[v] ?? v
    : k === "duration" ? (() => { const b = DURATION_BUCKETS.find((x) => x.id === v); return b ? (lang === "en" ? b.en : b.fr) : v; })()
    : k === "creator" ? (v === "store" ? t("Magasin", "Shop") : "DJ")
    : v;
  const titles: Record<FacetKey, string> = { type: t("Type", "Type"), style: t("Style", "Style"), duration: t("Durée", "Duration"), creator: t("DJ ou magasin", "DJ or shop"), city: t("Ville", "City") };
  const groups: FilterGroup[] = FACETS.map((k) => {
    const list = [...counts[k].entries()];
    for (const v of sel[k]) if (!list.some(([x]) => x === v)) list.push([v, 0]);
    const order = k === "type" ? ["en_cours", "a_venir", "replay", "mix", "auto"] : k === "duration" ? DURATION_BUCKETS.map((b) => b.id) : null;
    list.sort((a, b) => (order ? order.indexOf(a[0]) - order.indexOf(b[0]) : b[1] - a[1] || a[0].localeCompare(b[0])));
    return { key: k, title: titles[k], entries: list, selected: sel[k], defaultOpen: k === "type" || k === "style" };
  });
  const total = FACETS.reduce((n, k) => n + sel[k].length, 0);
  const toggle = (k: string, v: string) => setSel((s) => ({ ...s, [k as FacetKey]: s[k as FacetKey].includes(v) ? s[k as FacetKey].filter((x) => x !== v) : [...s[k as FacetKey], v] }));
  const clear = () => setSel(emptySel());

  const located = useMemo(() => new Set(filtered.filter((l) => l.dj?.lat != null).map((l) => l.dj!.id)).size, [filtered]);


  return (
    <div className="section">
      <h1 className="display" style={{ fontSize: "clamp(34px,5vw,56px)", marginBottom: 6 }}>{t("Explorer", "Explore")}</h1>

      <input
        className="explorer-search"
        type="search"
        placeholder={t("Chercher un style, un DJ, un magasin, une ville…", "Search for a style, a DJ, a shop, a city…")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label={t("Rechercher", "Search")}
      />
      <div className="explorer-toolbar">
        <button className={`chip explorer-filter-btn${total > 0 ? " is-selected" : ""}`} onClick={() => setOpen(true)}>
          <FilterIcon /> {t("Filtres", "Filters")}{total > 0 && <b>{total}</b>}
        </button>
        <div className="tabs" style={{ marginBottom: 0 }}>
          <button className={`tab${view === "liste" ? " is-active" : ""}`} onClick={() => setView("liste")}>{t("Liste", "List")}</button>
          <button className={`tab${view === "carte" ? " is-active" : ""}`} onClick={() => setView("carte")}>{t("Carte", "Map")}</button>
        </div>
      </div>
      {total > 0 && (
        <div className="digger-filterbar" role="group" aria-label={t("Filtres actifs", "Active filters")}>
          {FACETS.flatMap((k) => sel[k].map((v) => (
            <button key={`${k}:${v}`} className="chip is-selected" onClick={() => toggle(k, v)} aria-label={`${t("Retirer", "Remove")} ${label(k, v)}`}>{label(k, v)} ✕</button>
          )))}
          <button className="chip" onClick={clear}>{t("Tout effacer", "Clear all")}</button>
        </div>
      )}
      <BacFilters open={open} onClose={() => setOpen(false)} groups={groups} onToggle={toggle} onClear={clear} label={label} />

      <div className="explorer-layout">
        <aside className="explorer-side" aria-label={t("Filtres", "Filters")}>
          {groups.filter((g) => g.entries.length > 0).map((g) => (
            <div key={g.key} className="explorer-side-group">
              <div className="mono-label">{g.title}</div>
              <div className="explorer-side-chips">
                {g.entries.slice(0, 10).map(([v, n]) => (
                  <button key={v} className={`chip${g.selected.includes(v) ? " is-selected" : ""}`} aria-pressed={g.selected.includes(v)} onClick={() => toggle(g.key, v)}>{label(g.key, v)}<span className="chip-n">{n}</span></button>
                ))}
              </div>
            </div>
          ))}
        </aside>
        <div className="explorer-main">
      <p className="mono-label" style={{ margin: "14px 0 4px" }}>
        {filtered.length + filteredMixes.length} {t("résultat", "result")}{filtered.length + filteredMixes.length > 1 ? "s" : ""}
      </p>

      {view === "carte" && (
        <>
          <LiveMap lives={filtered} />
          <p className="hint" style={{ margin: "8px 0 20px" }}>
            <span className="legend-dot pin-live" /> {t("En direct", "Live")} <span className="legend-dot pin-soon" /> {t("À venir", "Coming up")} <span className="legend-dot pin-replay" /> Replay
            {" · "}
            {lang === "en" ? `${located} creator${located > 1 ? "s" : ""} located out of ${new Set(filtered.map((l) => l.dj_id)).size}` : `${located} créateur${located > 1 ? "s" : ""} localisé${located > 1 ? "s" : ""} sur ${new Set(filtered.map((l) => l.dj_id)).size}`}
          </p>
        </>
      )}

      {filtered.length + filteredMixes.length > 0 ? (
        <>
          {filteredMixes.length > 0 && (
            <ul className="list">
              {filteredMixes.map((m) => (
                <li key={m.id}>
                  <Link href={`/mix/${m.slug}`} className="list-row">
                    <div>
                      <div className="t">{m.title} · {mixTypeLabel(m)}</div>
                      <div className="a">{[m.style, m.duration_minutes ? formatDuration(m.duration_minutes) : null, m.dj?.name ? t(`par ${m.dj.name}`, `by ${m.dj.name}`) : null].filter(Boolean).join(" · ")}</div>
                    </div>
                    <span className="p" aria-hidden="true">▶</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {filtered.length > 0 && (
            <div className="grid" style={filteredMixes.length ? { marginTop: 22 } : undefined}>
              {filtered.map((l) => (
                <LiveCard key={l.id} live={l} lang={lang} />
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="empty">{t("Rien ne correspond à ta recherche.", "Nothing matches your search.")}</p>
      )}
      {filtered.length === 0 && (
        <div className="empty-card">
          <strong>{t("Aucun live en ce moment.", "No live right now.")}</strong>
          <p>{t("Active l'alerte : tu reçois un message quand un DJ ou un magasin passe en direct.", "Turn on the alert: you get a message when a DJ or a shop goes live.")}</p>
          <Link className="btn-ghost" href="/alertes"><BellIcon /> {t("Être prévenu", "Get notified")}</Link>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}
