"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n";

/**
 * Quand l'auditeur quitte le Digger ou la Radio en pleine écoute, la page est « garée » ici : une copie sans affichage
 * continue de jouer et d'enchaîner les disques (et les bacs pour la radio) pendant qu'il navigue sur le site.
 * Un petit bandeau en bas permet de mettre en pause, passer au suivant, revenir ou arrêter.
 */
export type ParkedApi = { toggle: () => void; next: () => void };
export type ParkedInfo = { playing: boolean; title: string; artist: string };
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
          <div className="bg-dock" role="region" aria-label={t("Lecture en cours", "Now playing")}>
            <div className="bg-dock-info">
              <strong>{parked.label}</strong>
              <span>{info ? `${info.artist} · ${info.title}` : "…"}</span>
            </div>
            <button className="bg-dock-btn" onClick={() => apiRef.current?.toggle()} aria-label={info?.playing ? t("Pause", "Pause") : t("Lecture", "Play")}>{info?.playing ? "❚❚" : "▶"}</button>
            <button className="bg-dock-btn" onClick={() => apiRef.current?.next()} aria-label={t("Disque suivant", "Next record")}>⏭</button>
            <Link className="bg-dock-link" href={parked.href}>{t("Ouvrir", "Open")}</Link>
            <button className="bg-dock-btn" onClick={() => setParked(null)} aria-label={t("Arrêter", "Stop")}>✕</button>
          </div>
        </>
      )}
    </BgContext.Provider>
  );
}
