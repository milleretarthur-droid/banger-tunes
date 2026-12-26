"use client";

import DiscogsLink from "./DiscogsLink";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ConsentGate, useConsent } from "@/lib/consent";
import { safeHttpsUrl } from "@/lib/urls";
import { formatPrice } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";

export type PlaylistRecord = {
  ref: string;
  title: string;
  subtitle: string | null;
  url: string | null;
  price: number | null;
  bought: boolean;
  release_id: number | null;
  video_id: string | null;
  source_kind: "live" | "mix" | null;
  source_id: string | null;
};

/** Boutons de lecture en traits pleins (couleur du texte, blanc) : pas de glyphes emoji. */
function Ico({ k }: { k: "play" | "pause" | "prev" | "next" }) {
  const d = { play: <path d="M8 5v14l11-7z" />, pause: <><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></>, prev: <><rect x="5" y="5" width="2.6" height="14" rx="1" /><path d="M19 5v14L9 12z" /></>, next: <><rect x="16.4" y="5" width="2.6" height="14" rx="1" /><path d="M5 5v14l10-7z" /></> }[k];
  return <svg className="fav-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">{d}</svg>;
}

const playable = (r: PlaylistRecord) => Boolean(r.video_id || r.release_id);

/**
 * Playlist de la wantlist : on réécoute les disques mis de côté (extrait YouTube repéré sur Discogs) et on les achète d'un clic
 * (lien de l'annonce). Les disques sans extrait connu gardent leur lien d'achat, et un lien vers le live d'origine.
 */
export default function FavPlaylist({ records, onBought, mixSlugs = {}, playLabel, extra, lead }: { records: PlaylistRecord[]; lead?: ReactNode; playLabel?: string; extra?: (r: PlaylistRecord) => ReactNode; onBought?: (r: PlaylistRecord, bought: boolean) => void; mixSlugs?: Record<string, string> }) {
  const t = useT();
  const lang = useLang();
  const { consent } = useConsent();
  const [idx, setIdx] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [dead, setDead] = useState<Set<string>>(new Set()); // disques dont aucun extrait n'a été trouvé
  const boxRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const cache = useRef<Map<string, string | null>>(new Map());
  const recs = useRef(records);
  recs.current = records;
  const idxRef = useRef<number | null>(null);
  idxRef.current = idx;

  const nextFrom = useCallback((from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < recs.current.length; i += dir) {
      const r = recs.current[i];
      if (playable(r) && !dead.has(r.ref)) return i;
    }
    return null;
  }, [dead]);
  const nextRef = useRef(nextFrom);
  nextRef.current = nextFrom;

  const markDead = useCallback((ref: string) => setDead((d) => new Set(d).add(ref)), []);

  // Vidéo d'un disque : celle enregistrée au moment du ♡, sinon la première vidéo de sa fiche Discogs.
  const videoFor = useCallback(async (r: PlaylistRecord): Promise<string | null> => {
    if (r.video_id) return r.video_id;
    if (cache.current.has(r.ref)) return cache.current.get(r.ref) ?? null;
    let id: string | null = null;
    if (r.release_id) {
      try {
        const res = await fetch(`/api/discogs/release/${r.release_id}`);
        if (res.ok) id = ((await res.json()) as { videos?: { id: string }[] }).videos?.[0]?.id ?? null;
      } catch {
        /* pas d'extrait */
      }
    }
    cache.current.set(r.ref, id);
    return id;
  }, []);

  const go = useCallback(async (i: number | null) => {
    if (i === null) {
      setIdx(null);
      setPlaying(false);
      try {
        playerRef.current?.stopVideo?.();
      } catch {
        /* rien */
      }
      return;
    }
    const r = recs.current[i];
    if (!r) return;
    setIdx(i);
    const id = await videoFor(r);
    if (idxRef.current !== i) return; // l'auditeur est passé à autre chose
    if (!id) {
      markDead(r.ref);
      const n = nextRef.current(i, 1);
      return void go(n);
    }
    try {
      playerRef.current?.loadVideoById?.(id);
    } catch {
      /* le lecteur n'est pas encore prêt : l'effet ci-dessous reprend */
    }
  }, [videoFor, markDead]);
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    if (consent !== "yes" || idx === null) return;
    const w = window as any;
    const init = () => {
      if (playerRef.current || !boxRef.current) return;
      const el = document.createElement("div");
      boxRef.current.prepend(el);
      playerRef.current = new w.YT.Player(el, {
        host: "https://www.youtube-nocookie.com",
        width: "100%",
        height: "100%",
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: () => setReady(true),
          onStateChange: (e: any) => {
            if (e.data === 1) setPlaying(true);
            else if (e.data === 2) setPlaying(false);
            else if (e.data === 0) {
              const cur = idxRef.current;
              if (cur !== null) void goRef.current(nextRef.current(cur, 1));
            }
          },
          onError: () => {
            const cur = idxRef.current;
            if (cur === null) return;
            markDead(recs.current[cur]?.ref ?? "");
            void goRef.current(nextRef.current(cur, 1));
          },
        },
      });
    };
    if (w.YT?.Player) init();
    else {
      const prev = w.onYouTubeIframeAPIReady;
      w.onYouTubeIframeAPIReady = () => {
        prev?.();
        init();
      };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        s.async = true;
        document.head.appendChild(s);
      }
    }
  }, [consent, idx === null, markDead]); // eslint-disable-line react-hooks/exhaustive-deps

  // Le lecteur vient de devenir prêt : on lance le disque choisi.
  useEffect(() => {
    if (ready && idxRef.current !== null) void goRef.current(idxRef.current);
  }, [ready]);
  useEffect(() => () => {
    try {
      playerRef.current?.destroy?.();
    } catch {
      /* rien */
    }
    playerRef.current = null;
  }, []);

  const list = records;
  const count = list.filter((r) => playable(r) && !dead.has(r.ref)).length;
  const firstPlayable = list.findIndex((r) => playable(r));
  const cur = idx !== null ? list[idx] ?? null : null;
  const curLink = cur ? safeHttpsUrl(cur.url) : null;

  function toggle() {
    if (!playerRef.current) return;
    if (playing) playerRef.current.pauseVideo?.();
    else playerRef.current.playVideo?.();
  }

  if (list.length === 0) return null;
  return (
    <div className="fav-playlist">
      {cur === null ? (
        <div className="control-meta fav-lead-row">
          {lead}
          <button className="btn" disabled={firstPlayable < 0} onClick={() => void go(firstPlayable)}>
            <Ico k="play" /> {playLabel ?? t("Écouter ma wantlist", "Play my wantlist")} · {count}
          </button>
          {firstPlayable < 0 && <span className="hint">{t("Ajoute des disques depuis le Digger (♡) pour pouvoir les réécouter ici.", "Add records from the Digger (♡) to listen to them here.")}</span>}
        </div>
      ) : (
        <div className="fav-now">
          <ConsentGate service="YouTube">
            <div className="fav-player" ref={boxRef} />
          </ConsentGate>
          <div className="fav-now-info">
            <strong>{cur.title}</strong>
            <span>{[cur.subtitle, cur.price != null ? formatPrice(cur.price, lang) : null].filter(Boolean).join(" · ")}</span>
          </div>
          <div className="fav-now-ctl">
            <button className="digger-ctl" onClick={() => void go(nextFrom(idx as number, -1))} aria-label={t("Disque précédent", "Previous record")}><Ico k="prev" /></button>
            <button className="digger-ctl" onClick={toggle} aria-label={playing ? t("Pause", "Pause") : t("Lecture", "Play")}><Ico k={playing ? "pause" : "play"} /></button>
            <button className="digger-ctl" onClick={() => void go(nextFrom(idx as number, 1))} aria-label={t("Disque suivant", "Next record")}><Ico k="next" /></button>
            <DiscogsLink releaseId={curLink ? null : cur.release_id} url={curLink} label={t("Acheter sur Discogs", "Buy on Discogs")} />
          </div>
        </div>
      )}

      <ol className="fav-tracks">
        {list.map((r, i) => {
          const link = safeHttpsUrl(r.url);
          const can = playable(r) && !dead.has(r.ref);
          const origin = r.source_id ? (r.source_kind === "mix" ? (mixSlugs[r.source_id] ? `/mix/${mixSlugs[r.source_id]}` : null) : r.source_kind === "live" ? `/live/${r.source_id}` : null) : null;
          return (
            <li key={r.ref} className={`${i === idx ? "on" : ""}${r.bought ? " is-bought" : ""}`}>
              {can ? (
                <button className="fav-play" onClick={() => void go(i)} aria-label={`${t("Écouter", "Play")} ${r.title}`}><Ico k={i === idx && playing ? "pause" : "play"} /></button>
              ) : origin ? (
                <Link className="fav-play link" href={origin} aria-label={`${t("Écouter dans", "Listen in")} ${r.subtitle ?? ""}`} title={t("Pas d'extrait : écouter dans le mix", "No preview: listen in the mix")}>↗</Link>
              ) : (
                <button className="fav-play" disabled aria-label={t("Pas d'extrait", "No preview")}><Ico k="play" /></button>
              )}
              <div className="fav-track-info">
                <div className="fav-title">{r.title}</div>
                <div className="fav-sub">
                  {[r.subtitle, r.price != null ? formatPrice(r.price, lang) : null, !can ? (origin ? t("pas d'extrait · écouter dans le mix", "no preview · listen in the mix") : t("pas d'extrait trouvé", "no preview found")) : null].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div className="fav-actions">
                {extra?.(r)}
                <DiscogsLink releaseId={link ? null : r.release_id} url={link} className="dg-sm" label={t("Acheter sur Discogs", "Buy on Discogs")} />
                {r.source_kind === "live" && r.source_id && <Link className="chip" href={`/live/${r.source_id}`}>{t("Réécouter le live", "Replay the live")}</Link>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
