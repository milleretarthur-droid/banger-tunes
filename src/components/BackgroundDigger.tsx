"use client";

import CartIcon from "@/components/CartIcon";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n";
import FavoriteButton from "./FavoriteButton";
import PlaylistPicker from "./PlaylistPicker";
import type { FavInput } from "./FavoritesProvider";

/**
 * Quand l'auditeur quitte le Digger ou la Radio en pleine écoute, la page est « garée » ici : une copie sans affichage
 * continue de jouer et d'enchaîner les disques (et les bacs pour la radio) pendant qu'il navigue sur le site.
 * Un petit bandeau en bas permet de mettre en pause, passer au suivant, revenir ou arrêter.
 */
export type ParkedApi = { toggle: () => void; next: () => void; prev?: () => void; gotoTrack?: (i: number) => void; seek?: (sec: number) => void };
export type ParkedInfo = {
  playing: boolean; title: string; artist: string;
  /** Position et durée de la piste (secondes), pistes du disque, disque suivants, lien d'achat et favori : pour le lecteur déployé. */
  time?: number; duration?: number;
  tracks?: string[]; vIdx?: number;
  queue?: { artist: string; title: string }[];
  buyUrl?: string | null; price?: string | null;
  fav?: FavInput | null;
};
const fmt = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
export type Parked = {
  key: string;
  label: string;
  href: string;
  /** Rend la copie sans affichage ; `snapOut` et `apiRef`/`onInfo` la relient au bandeau. */
  render: (link: { snapOut: MutableRefObject<(() => unknown) | null>; apiRef: MutableRefObject<ParkedApi | null>; onInfo: (i: ParkedInfo) => void }) => ReactNode;
  snapOut: MutableRefObject<(() => unknown) | null>;
};

type Ctx = {
  park: (p: Parked) => void;
  peek: (key: string) => Parked | null;
  release: (key: string) => void;
  releaseOthers: (key: string) => void;
};
const BgContext = createContext<Ctx | null>(null);
export const useBackgroundDigger = () => useContext(BgContext);

export function BackgroundDiggerProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [parked, setParked] = useState<Parked | null>(null);
  const parkedRef = useRef<Parked | null>(null);
  const [info, setInfo] = useState<ParkedInfo | null>(null);
  const apiRef = useRef<ParkedApi | null>(null);
  const [open, setOpen] = useState(false);
  parkedRef.current = parked;

  const park = useCallback((p: Parked) => {
    window.dispatchEvent(new Event("bt:stop-global")); // un seul son à la fois
    setInfo(null);
    setParked(p);
  }, []);
  const peek = useCallback((key: string) => (parkedRef.current?.key === key ? parkedRef.current : null), []);
  const release = useCallback((key: string) => setParked((p) => (p && p.key === key ? null : p)), []);
  const releaseOthers = useCallback((key: string) => setParked((p) => (p && p.key !== key ? null : p)), []);

  useEffect(() => {
    const stop = () => setParked(null);
    window.addEventListener("bt:stop-bg", stop);
    return () => window.removeEventListener("bt:stop-bg", stop);
  }, []);
  useEffect(() => {
    document.body.classList.toggle("has-bgdock", Boolean(parked));
    if (!parked) setOpen(false);
    return () => document.body.classList.remove("has-bgdock");
  }, [parked]);

  const value = useMemo<Ctx>(() => ({ park, peek, release, releaseOthers }), [park, peek, release, releaseOthers]);

  return (
    <BgContext.Provider value={value}>
      {children}
      {parked && (
        <>
          <div className="bg-digger-hidden" aria-hidden>
            {parked.render({ snapOut: parked.snapOut, apiRef, onInfo: setInfo })}
          </div>
          {open && (
            <div className="bg-sheet" role="dialog" aria-label={t("Lecteur", "Player")}>
              <div className="bg-sheet-top">
                <button className="bg-chip" onClick={() => setOpen(false)}>⌄ {t("Réduire", "Collapse")}</button>
                <span className="bg-sheet-label">{parked.label}</span>
              </div>
              <h2 className="bg-sheet-title">{info?.title ?? "…"}</h2>
              <p className="bg-sheet-artist">{info?.artist}</p>
              <div className="bg-sheet-ctl">
                <button className="bg-dock-btn" onClick={() => apiRef.current?.prev?.()} aria-label={t("Disque précédent", "Previous record")}>⏮</button>
                <button className="bg-dock-btn bg-play" onClick={() => apiRef.current?.toggle()} aria-label={info?.playing ? t("Pause", "Pause") : t("Lecture", "Play")}>{info?.playing ? "❚❚" : "▶"}</button>
                <button className="bg-dock-btn" onClick={() => apiRef.current?.next()} aria-label={t("Disque suivant", "Next record")}>⏭</button>
              </div>
              <Prog info={info} onSeek={(x) => apiRef.current?.seek?.(x)} />
              <div className="bg-sheet-actions">
                {info?.fav && <FavoriteButton variant="icon" item={info.fav} />}
                {info?.fav && <PlaylistPicker item={info.fav} />}
                {info?.buyUrl && <a className="btn bg-buy" aria-label={t("Acheter sur Discogs (nouvel onglet)", "Buy on Discogs (new tab)")} href={info.buyUrl} target="_blank" rel="noopener noreferrer"><CartIcon />{info.price ? ` ${info.price}` : ""}</a>}
              </div>
              {info?.tracks && info.tracks.length > 0 && (
                <div className="bg-list">
                  <p className="bg-list-h">{t("Pistes", "Tracks")}</p>
                  {info.tracks.map((tr, i) => (
                    <button key={i} className={`bg-row${i === info.vIdx ? " on" : ""}`} onClick={() => apiRef.current?.gotoTrack?.(i)}>{tr || `${t("Piste", "Track")} ${i + 1}`}</button>
                  ))}
                </div>
              )}
              {info?.queue && info.queue.length > 0 && (
                <div className="bg-list">
                  <p className="bg-list-h">{t("À suivre", "Up next")}</p>
                  {info.queue.map((q, i) => <div key={i} className="bg-row bg-row-q"><strong>{q.artist}</strong> · {q.title}</div>)}
                </div>
              )}
              <Link className="bg-dock-link" href={parked.href} onClick={() => setOpen(false)}>{t("Ouvrir le Digger", "Open the Digger")}</Link>
            </div>
          )}
          <div className="bg-dock" role="region" aria-label={t("Lecture en cours", "Now playing")}>
            <div className="bg-dock-row">
              <div className="bg-dock-info">
                <strong>{parked.label}</strong>
                <span>{info ? `${info.artist} · ${info.title}` : "…"}</span>
              </div>
              <button className="bg-dock-btn" onClick={() => setOpen((o) => !o)} aria-label={open ? t("Réduire", "Collapse") : t("Déployer le lecteur", "Expand the player")} aria-expanded={open}>{open ? "⌄" : "⌃"}</button>
              <button className="bg-dock-btn" onClick={() => apiRef.current?.prev?.()} aria-label={t("Disque précédent", "Previous record")}>⏮</button>
              <button className="bg-dock-btn bg-play" onClick={() => apiRef.current?.toggle()} aria-label={info?.playing ? t("Pause", "Pause") : t("Lecture", "Play")}>{info?.playing ? "❚❚" : "▶"}</button>
              <button className="bg-dock-btn" onClick={() => apiRef.current?.next()} aria-label={t("Disque suivant", "Next record")}>⏭</button>
              <button className="bg-dock-btn bg-x" onClick={() => setParked(null)} aria-label={t("Arrêter", "Stop")}>✕</button>
            </div>
            <Prog info={info} onSeek={(x) => apiRef.current?.seek?.(x)} compact />
          </div>
        </>
      )}
    </BgContext.Provider>
  );
}

function Prog({ info, onSeek, compact = false }: { info: ParkedInfo | null; onSeek: (sec: number) => void; compact?: boolean }) {
  const d = info?.duration ?? 0;
  const tm = info?.time ?? 0;
  const pct = d > 0 ? Math.min(100, (tm / d) * 100) : 0;
  return (
    <div className={`bg-prog${compact ? " bg-prog-c" : ""}`}>
      <input type="range" min={0} max={Math.max(1, Math.floor(d))} step={1} value={Math.min(Math.floor(tm), Math.max(1, Math.floor(d)))} disabled={d <= 0} onChange={(e) => onSeek(Number(e.target.value))} style={{ ["--p" as string]: `${pct}%` }} aria-label="Progression" />
      <span>{fmt(tm)} / {fmt(d)}</span>
    </div>
  );
}
