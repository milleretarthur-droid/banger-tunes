"use client";

import { useConsent } from "@/lib/consent";
import { trackUsage, type UsageEvent } from "@/lib/usage";
import DigPanel from "@/components/DigPanel";
import { useGlobalPlayer } from "@/components/GlobalPlayer";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLang, useT } from "@/lib/i18n";
import type { BacItem, ReleaseMedia } from "@/lib/discogs";

/* eslint-disable @typescript-eslint/no-explicit-any */
type MediaState = ReleaseMedia | "loading" | "error";

function money(value: number | null, currency: string, lang: string): string | null {
  if (value == null) return null;
  try {
    return new Intl.NumberFormat(lang === "en" ? "en-GB" : "fr-FR", { style: "currency", currency }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Radio : enchaîne les bacs de plusieurs vendeurs. `onNext` est appelé quand ce bac a assez joué, est fini ou inutilisable. */
export type RadioProps = { perCrate: number; onNext: (reason: "played" | "error") => void; onRecord?: () => void };

const MAX_GENRE_MISSES = 12;
const tagsOf = (m: ReleaseMedia): string[] => [...(m.genres ?? []), ...(m.styles ?? [])];

export default function Digger({ username, configured, radio, initialStyle, mini = false }: { username: string; configured: boolean; radio?: RadioProps; initialStyle?: string | null; mini?: boolean }) {
  const t = useT();
  const lang = useLang();
  const [items, setItems] = useState<BacItem[]>([]);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(configured);
  const [loadError, setLoadError] = useState<string | null>(configured ? null : "not_configured");
  const [index, setIndex] = useState(0);
  const [vIdx, setVIdx] = useState(0);
  const [media, setMedia] = useState<Record<number, MediaState>>({});
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const gp = useGlobalPlayer();
  const handoff = useRef<{ playing: boolean; videoId: string | null; title: string; sub: string; href: string } | null>(null);
  const [playerReady, setPlayerReady] = useState(false);
  const [skipped, setSkipped] = useState(0);
  const [atEnd, setAtEnd] = useState(false);
  const [digFor, setDigFor] = useState<BacItem | null>(null);
  const [genre, setGenre] = useState<string | null>(initialStyle?.trim() || null);
  const [genreStuck, setGenreStuck] = useState(false);

  const boxRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const startedRef = useRef(false);
  const loadedKey = useRef<string | null>(null);
  const pageRef = useRef(0);
  const fetchingPage = useRef(false);
  const dir = useRef<1 | -1>(1);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const sellerRef = useRef(username);
  const playedRef = useRef<Set<number>>(new Set());
  const missRef = useRef(0);
  const radioRef = useRef(radio);
  radioRef.current = radio;
  const state = useRef({ items, index, vIdx, media });
  state.current = { items, index, vIdx, media };

  // ---------- Inventaire (pages de 100, la suite se charge au fil de l'écoute) ----------
  const loadPage = useCallback(
    async (p: number) => {
      if (fetchingPage.current) return;
      fetchingPage.current = true;
      try {
        const res = await fetch(`/api/discogs/inventory?username=${encodeURIComponent(username)}&page=${p}`);
        if (sellerRef.current !== username) return; // la radio est passée à un autre bac entre-temps
        if (!res.ok) {
          if (p === 1) setLoadError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "unavailable");
          return;
        }
        const d = (await res.json()) as { items: BacItem[]; pages: number; total: number };
        if (sellerRef.current !== username) return;
        pageRef.current = p;
        setPages(d.pages);
        setTotal(d.total);
        setItems((prev) => {
          const seen = new Set(prev.map((x) => x.listingId));
          return [...prev, ...d.items.filter((x) => !seen.has(x.listingId))];
        });
      } catch {
        if (p === 1) setLoadError("unavailable");
      } finally {
        fetchingPage.current = false;
        if (p === 1) setLoading(false);
      }
    },
    [username],
  );

  useEffect(() => {
    if (!configured) return;
    if (sellerRef.current !== username) {
      // Radio : autre bac, même lecteur (la lecture continue sans nouvelle action)
      sellerRef.current = username;
      setItems([]); setIndex(0); setVIdx(0); setPages(1); setTotal(0); setSkipped(0); setAtEnd(false); setDigFor(null);
      setLoadError(null); setLoading(true); setGenreStuck(false);
      pageRef.current = 0; fetchingPage.current = false; loadedKey.current = null; missRef.current = 0;
      playedRef.current = new Set();
    }
    void loadPage(1);
  }, [configured, loadPage, username]);

  useEffect(() => {
    if (items.length > 0 && index >= items.length - 8 && pageRef.current < pages) void loadPage(pageRef.current + 1);
  }, [index, items.length, pages, loadPage]);

  // ---------- Vidéos des disques (préchargées pour le disque en cours et les deux suivants) ----------
  const ensureMedia = useCallback(async (releaseId: number) => {
    if (state.current.media[releaseId]) return;
    setMedia((m) => (m[releaseId] ? m : { ...m, [releaseId]: "loading" }));
    state.current.media[releaseId] = "loading";
    try {
      const res = await fetch(`/api/discogs/release/${releaseId}`);
      const next: MediaState = res.ok ? ((await res.json()) as ReleaseMedia) : "error";
      setMedia((m) => ({ ...m, [releaseId]: next }));
    } catch {
      setMedia((m) => ({ ...m, [releaseId]: "error" }));
    }
  }, []);

  useEffect(() => {
    for (const it of items.slice(index, index + 3)) void ensureMedia(it.releaseId);
  }, [items, index, ensureMedia]);

  const current = items[index] ?? null;
  const cm = current ? media[current.releaseId] : undefined;
  const videos = cm && typeof cm === "object" ? cm.videos : [];

  // ---------- Navigation ----------
  const goRelease = useCallback((delta: 1 | -1) => {
    const { items: list, index: i } = state.current;
    const target = i + delta;
    dir.current = delta;
    if (target < 0) return;
    const r = radioRef.current;
    if (r && delta === 1 && playedRef.current.size >= r.perCrate) return r.onNext("played");
    if (target >= list.length) return r ? r.onNext(playedRef.current.size > 0 ? "played" : "error") : setAtEnd(true);
    setAtEnd(false);
    setVIdx(0);
    setIndex(target);
  }, []);

  const jumpTo = useCallback((target: number) => {
    const { items: list } = state.current;
    if (target < 0 || target >= list.length) return;
    dir.current = 1;
    setAtEnd(false);
    setVIdx(0);
    setIndex(target);
  }, []);

  const goVideo = useCallback(
    (delta: 1 | -1) => {
      const { items: list, index: i, vIdx: v, media: m } = state.current;
      const cur = list[i];
      const mm = cur ? m[cur.releaseId] : undefined;
      const count = mm && typeof mm === "object" ? mm.videos.length : 0;
      const target = v + delta;
      if (target >= 0 && target < count) return setVIdx(target);
      goRelease(delta);
    },
    [goRelease],
  );

  // Disque sans vidéo (ou fiche introuvable) : on passe au suivant, dans le sens de l'écoute.
  useEffect(() => {
    if (!current) return;
    if (cm === "error" || (cm && typeof cm === "object" && cm.videos.length === 0)) {
      setSkipped((s) => s + 1);
      goRelease(dir.current);
    }
  }, [current, cm, goRelease]);

  // Filtre par genre : les disques dont le genre ou le style ne correspond pas sont sautés (au plus 12 d'affilée).
  useEffect(() => {
    if (!current || !genre || !cm || typeof cm !== "object") return;
    if (tagsOf(cm).some((x) => x.toLowerCase() === genre.toLowerCase())) {
      missRef.current = 0;
      setGenreStuck(false);
      return;
    }
    if (missRef.current >= MAX_GENRE_MISSES) {
      setGenreStuck(true);
      radioRef.current?.onNext(playedRef.current.size > 0 ? "played" : "error");
      return;
    }
    missRef.current += 1;
    goRelease(dir.current);
  }, [current, cm, genre, goRelease]);

  // Radio : un bac introuvable, privé ou vide ne bloque pas la suite.
  const isRadio = Boolean(radio);
  useEffect(() => {
    if (!isRadio || !configured) return;
    if (loadError || (!loading && items.length === 0)) {
      const id = setTimeout(() => radioRef.current?.onNext("error"), 1500);
      return () => clearTimeout(id);
    }
  }, [isRadio, configured, loadError, loading, items.length]);

  // ---------- Lecteur YouTube ----------
  const { consent, ready: consentReady, accept: acceptMedia } = useConsent();
  // Mesure anonyme : uniquement après « Accepter » sur la bannière.
  const consentRef = useRef(consent);
  consentRef.current = consent;
  const track = useCallback((e: UsageEvent) => {
    if (consentRef.current === "yes") trackUsage(e, username);
  }, [username]);
  const actions = useRef({ ended: () => {}, broken: () => {} });
  actions.current = {
    ended: () => {
      track("listen_complete");
      if (radioRef.current) goRelease(1); // radio : un extrait par disque
      else goVideo(1);
    },
    broken: () => {
      setSkipped((s) => s + 1);
      goVideo(dir.current);
    },
  };

  // Quand l'auditeur quitte la page en pleine écoute, le son continue dans le mini-lecteur global (là où il en était).
  const gpPlay = useRef(gp?.play);
  gpPlay.current = gp?.play;
  useEffect(() => {
    return () => {
      const h = handoff.current;
      if (!h || !h.playing || !h.videoId) return;
      let t = 0;
      try {
        t = Math.floor(playerRef.current?.getCurrentTime?.() ?? 0);
      } catch {
        /* position inconnue : on repart du début */
      }
      gpPlay.current?.({ key: `digger:${h.videoId}`, kind: "mix", platform: "youtube", url: `https://www.youtube.com/watch?v=${h.videoId}`, title: h.title, subtitle: h.sub, href: h.href }, t || null);
    };
  }, []);

  useEffect(() => {
    if (consent !== "yes") return; // rien n'est chargé depuis YouTube avant le consentement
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
          onReady: () => setPlayerReady(true),
          onStateChange: (e: any) => {
            if (e.data === 1) {
              const cur = state.current.items[state.current.index];
              if (cur && !playedRef.current.has(cur.releaseId)) {
                playedRef.current.add(cur.releaseId);
                radioRef.current?.onRecord?.();
              }
              startedRef.current = true;
              setStarted(true);
              setPlaying(true);
            } else if (e.data === 2) setPlaying(false);
            else if (e.data === 0) actions.current.ended();
          },
          onError: () => actions.current.broken(),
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
    return () => {
      try {
        playerRef.current?.destroy?.();
      } catch {
        /* rien à faire */
      }
      playerRef.current = null;
    };
  }, [consent]);

  // Un disque hors du genre choisi ne se lance jamais (il est sauté avant que son extrait ne démarre).
  const genreMismatch = Boolean(genre && cm && typeof cm === "object" && !tagsOf(cm).some((x) => x.toLowerCase() === genre.toLowerCase()));
  const videoId = current && !genreMismatch && videos[vIdx] ? videos[vIdx].id : null;
  handoff.current = { playing, videoId, title: current?.title ?? "", sub: current?.artist ?? "", href: typeof window !== "undefined" ? window.location.pathname : "/digger" };
  useEffect(() => {
    if (!playerReady || !videoId || !current) return;
    const key = `${current.releaseId}:${videoId}`;
    if (loadedKey.current === key) return;
    loadedKey.current = key;
    try {
      if (startedRef.current) playerRef.current.loadVideoById(videoId);
      else playerRef.current.cueVideoById(videoId);
    } catch {
      /* lecteur pas prêt : l'effet repartira au prochain changement */
    }
  }, [playerReady, videoId, current]);

  function start() {
    startedRef.current = true;
    setStarted(true);
    try {
      playerRef.current?.playVideo();
    } catch {
      /* ignoré */
    }
  }

  function togglePlay() {
    if (!started) return start();
    try {
      if (playing) playerRef.current?.pauseVideo();
      else playerRef.current?.playVideo();
    } catch {
      /* ignoré */
    }
  }

  function shuffle() {
    setItems((prev) => [...prev.slice(0, index + 1), ...shuffled(prev.slice(index + 1))]);
  }

  // ---------- Clavier et balayage ----------
  useEffect(() => {
    if (mini) return; // sur l'accueil, les flèches du clavier gardent leur rôle de défilement de la page
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowDown") { e.preventDefault(); track("skip"); goRelease(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); goRelease(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); track("skip"); goVideo(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); goVideo(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goRelease, goVideo, track, mini]);

  function onTouchEnd(e: React.TouchEvent) {
    const s = touch.current;
    touch.current = null;
    if (!s) return;
    const dx = e.changedTouches[0].clientX - s.x;
    const dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx)) {
      if (dy < 0) track("skip");
      goRelease(dy < 0 ? 1 : -1);
    } else if (Math.abs(dx) > 60) {
      if (dx < 0) track("skip");
      goVideo(dx < 0 ? 1 : -1);
    }
  }

  const errorText: Record<string, string> = {
    not_configured: t("Le Digger n'est pas encore activé sur ce site (clés Discogs manquantes).", "Digger is not enabled on this site yet (Discogs keys missing)."),
    not_found: t("Vendeur introuvable, ou inventaire privé ou vide.", "Seller not found, or inventory private or empty."),
    rate_limited: t("Trop de demandes pour le moment. Réessaie dans une minute.", "Too many requests right now. Try again in a minute."),
    unavailable: t("Discogs ne répond pas pour le moment. Réessaie dans un instant.", "Discogs is not responding right now. Try again shortly."),
  };
  const genreOptions = (() => {
    const count = new Map<string, number>();
    for (const it of items) {
      const m = media[it.releaseId];
      if (m && typeof m === "object") for (const g of new Set(tagsOf(m))) count.set(g, (count.get(g) ?? 0) + 1);
    }
    const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([g]) => g);
    return genre && !top.some((g) => g.toLowerCase() === genre.toLowerCase()) ? [genre, ...top] : top;
  })();
  function pickGenre(g: string | null) {
    missRef.current = 0;
    setGenreStuck(false);
    setGenre(g);
  }
  const price = current ? money(current.price, current.currency, lang) : null;
  const hasStage = items.length > 0;
  const controls = (
    <>
      <button className="digger-ctl" onClick={() => goRelease(-1)} aria-label={t("Disque précédent", "Previous record")} title={t("Disque précédent", "Previous record")}>⏮</button>
      <button className="digger-ctl" onClick={() => goVideo(-1)} aria-label={t("Piste précédente", "Previous track")} title={t("Piste précédente", "Previous track")}>◀</button>
      <button className="digger-ctl big" onClick={togglePlay} aria-label={playing ? t("Pause", "Pause") : t("Lecture", "Play")}>{playing ? "❚❚" : "▶"}</button>
      <button className="digger-ctl" onClick={() => { track("skip"); goVideo(1); }} aria-label={t("Piste suivante", "Next track")} title={t("Piste suivante", "Next track")}>▶</button>
      <button className="digger-ctl" onClick={() => { track("skip"); goRelease(1); }} aria-label={t("Disque suivant", "Next record")} title={t("Disque suivant", "Next record")}>⏭</button>
    </>
  );
  const crateRef = useRef<HTMLOListElement | null>(null);
  useEffect(() => {
    const box = crateRef.current;
    const row = box?.children[index] as HTMLElement | undefined;
    if (!box || !row) return;
    const top = row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2;
    box.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, [index, items.length]);

  return (
    <div className={`digger${mini ? " digger-mini" : ""}`}>
      <header className="digger-top">
        <div>
          {mini ? <h3 className="digger-mini-title">{t("Le bac de", "The crate of")} {username}</h3> : <h1 className="display">{t("Le bac de", "The crate of")} {username}</h1>}
          {hasStage && <p className="sub">{items.length} {t("disques en vente", "records for sale")}</p>}
        </div>
        {hasStage && (
          <div className="digger-meta">
            <span>{index + 1} / {total || items.length}</span>
            <button className="chip" onClick={shuffle}>⤮ {t("Mélanger", "Shuffle")}</button>
          </div>
        )}
      </header>

      {hasStage && (genreOptions.length > 0 || genre) && (
        <div className="digger-genres" role="group" aria-label={t("Filtrer par genre", "Filter by genre")}>
          <button className={`chip${!genre ? " is-selected" : ""}`} onClick={() => pickGenre(null)}>{t("Tous les genres", "All genres")}</button>
          {genreOptions.map((g) => (
            <button key={g} className={`chip${genre?.toLowerCase() === g.toLowerCase() ? " is-selected" : ""}`} onClick={() => pickGenre(genre?.toLowerCase() === g.toLowerCase() ? null : g)}>{g}</button>
          ))}
          <span className="hint">{t("Les genres apparaissent au fil de l'écoute.", "Genres appear as you listen.")}</span>
        </div>
      )}
      {genre && genreStuck && <p className="hint">{t(`Pas d'autre disque « ${genre} » dans la suite de ce bac pour l'instant.`, `No more “${genre}” records further down this crate for now.`)}</p>}

      {loading && <p className="muted">{t("Chargement du bac…", "Loading the crate…")}</p>}
      {loadError && <p className="error">{errorText[loadError] ?? errorText.unavailable}</p>}
      {!loading && !loadError && items.length === 0 && <p className="muted">{t("Aucun disque en vente pour ce vendeur.", "No records for sale from this seller.")}</p>}

      <div className="digger-stage" style={hasStage ? undefined : { display: "none" }}>
        <div className="digger-main">
          <div className="digger-player" ref={boxRef}>
            {consent !== "yes" && (
              <div className="consent-gate">
                <p>{t("Pour écouter les extraits, autorise le lecteur YouTube (cookies possibles, ton adresse IP lui est transmise).", "To listen to the previews, allow the YouTube player (cookies possible, your IP address is sent to it).")}</p>
                <button type="button" className="btn" onClick={acceptMedia} disabled={!consentReady}>{t("Autoriser le lecteur YouTube", "Allow the YouTube player")}</button>
              </div>
            )}
            {consent === "yes" && !started && (
              <button className="digger-start" onClick={start} disabled={!videoId} aria-label={t("Lancer l'écoute", "Start listening")}>
                <span className="digger-start-disc" aria-hidden />
                <span>{videoId ? `▶ ${t("Lancer l'écoute", "Start listening")}` : t("Recherche d'un extrait…", "Looking for a preview…")}</span>
              </button>
            )}
          </div>

          {current && (
            <div className="digger-card" onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={onTouchEnd}>
              <div className="digger-segs" role="tablist" aria-label={t("Pistes du disque", "Tracks of the record")}>
                {videos.map((v, i) => (
                  <button key={v.id} className={`digger-seg${i === vIdx ? " on" : ""}${i < vIdx ? " done" : ""}`} onClick={() => setVIdx(i)} title={v.title} aria-label={v.title || `${t("Piste", "Track")} ${i + 1}`} />
                ))}
              </div>
              <p className="digger-track">{videos[vIdx]?.title || (cm === "loading" || !cm ? t("Chargement…", "Loading…") : "")}</p>
              <h2 className="digger-title">{current.title}</h2>
              <p className="digger-details">{[current.artist, price, current.condition].filter(Boolean).join(" · ")}</p>

              <div className="digger-controls digger-controls-card">
                <button className="digger-ctl" onClick={() => goRelease(-1)} aria-label={t("Disque précédent", "Previous record")}>◀</button>
                <a className="btn digger-buy" href={current.url} target="_blank" rel="noopener noreferrer" onClick={() => track("buy_click")} aria-label={t("Acheter chez le vendeur, sur Discogs (nouvel onglet)", "Buy from the seller, on Discogs (new tab)")}>{t("Acheter chez le vendeur", "Buy from the seller")}</a>
                <button className="digger-ctl" onClick={() => { track("skip"); goRelease(1); }} aria-label={t("Disque suivant", "Next record")}>▶</button>
              </div>
              <div className="digger-controls digger-controls-extra">{controls}</div>

              <p className="hint digger-buy-note">{t("« Acheter » ouvre l'annonce du vendeur sur Discogs.", "“Buy” opens the seller's listing on Discogs.")}</p>
              {skipped > 0 && <p className="hint">{t(`${skipped} disque(s) ou piste(s) sans extrait lisible ont été sautés.`, `${skipped} record(s) or track(s) without a playable preview were skipped.`)}</p>}
              {atEnd && <p className="hint">{t("Tu es au bout du bac.", "You've reached the end of the crate.")}</p>}
            </div>
          )}
        </div>

        <aside className="digger-crate" aria-label={t("Le bac", "The crate")}>
          <h3 className="digger-crate-title">{t("Dans le bac", "In the crate")} · {items.length}</h3>
          <ol className="digger-crate-list" ref={crateRef}>
            {items.map((it, i) => {
              const pr = money(it.price, it.currency, lang);
              return (
                <li key={it.listingId} className={i === index ? "on" : i < index ? "done" : ""}>
                  <button onClick={() => jumpTo(i)}>
                    <span className="n">{i === index ? (playing ? <i className="eq" aria-hidden><b /><b /><b /></i> : "▶") : "⠿"}</span>
                    <span className="t"><strong>{it.title}</strong><em>{it.artist}</em></span>
                    {pr && <span className="p">{pr}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>

      {current && (
        <div className="digger-buybar">
          <div className="digger-controls digger-controls-bar">{controls}</div>
          <div className="digger-buybar-info">
            <strong>{current.artist}</strong>
            <span>{current.title}</span>
          </div>
          <a className="btn digger-buy digger-buy-bar" href={current.url} target="_blank" rel="noopener noreferrer" onClick={() => track("buy_click")} aria-label={t("Acheter chez le vendeur, sur Discogs (nouvel onglet)", "Buy from the seller, on Discogs (new tab)")}>
            {t("Acheter", "Buy")}{price ? ` · ${price}` : ""}
          </a>
          <button type="button" className="btn-ghost digger-dig" onClick={() => setDigFor(current)}>🔎 {t("Creuser", "Dig deeper")}</button>
        </div>
      )}
      {digFor && <DigPanel listingId={digFor.listingId} artist={digFor.artist} title={digFor.title} seller={username} onClose={() => setDigFor(null)} />}

      <footer className="digger-legal">
        <p>
          <a href={`https://www.discogs.com/seller/${encodeURIComponent(username)}/profile`} target="_blank" rel="noopener noreferrer">Data provided by Discogs.</a>{" "}
          This application uses Discogs&apos; API but is not affiliated with, sponsored or endorsed by Discogs.
        </p>
        <p>{t("Les extraits viennent de YouTube (liens renseignés sur Discogs) et ne sont pas disponibles pour tous les disques. Disponibilité et prix : voir l'annonce Discogs.", "Previews come from YouTube (links listed on Discogs) and are not available for every record. Availability and price: see the Discogs listing.")}</p>
      </footer>
    </div>
  );
}
