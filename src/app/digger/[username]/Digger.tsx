"use client";

import VinylProgress from "@/components/VinylProgress";
import { useConsent } from "@/lib/consent";
import { trackUsage, type UsageEvent } from "@/lib/usage";
import DigPanel from "@/components/DigPanel";
import { useBackgroundDigger, type ParkedApi, type ParkedInfo } from "@/components/BackgroundDigger";
import type { MutableRefObject } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLang, useT } from "@/lib/i18n";
import type { BacItem, ReleaseMedia } from "@/lib/discogs";
import type { FavInput } from "@/components/FavoritesProvider";
import FavoriteButton from "@/components/FavoriteButton";
import FollowSeller from "@/components/FollowSeller";
import BackButton from "@/components/BackButton";
import { FilterIcon, SearchIcon } from "@/components/Icons";
import PlaylistPicker from "@/components/PlaylistPicker";
import DiscogsLink from "@/components/DiscogsLink";
import { useBarFav } from "@/components/MobileBar";
import BacFilters, { type FilterGroup } from "@/components/BacFilters";
import { emptyFilters, facetCounts, filterCount, matchesItem, matchesMedia, needsMedia, verdict, FACETS, PRICE_BUCKETS, type FacetKey, type Filters } from "@/lib/bac-filters";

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

/** Radio : enchaîne les bacs de plusieurs vendeurs. `onNext` est appelé quand ce bac a assez joué, est fini ou inutilisable. */
export type RadioProps = { perCrate: number; onNext: (reason: "played" | "error") => void; onRecord?: () => void };

/** Tout ce qu'il faut pour reprendre l'écoute là où elle en était (page quittée, ou retour sur la page). */
export type DiggerSnap = {
  username: string; items: BacItem[]; index: number; playIdx?: number; vIdx: number; media: Record<number, ReleaseMedia>;
  pages: number; total: number; page: number; filters: Filters; played: number[];
  playing: boolean; videoId: string | null; time: number;
};

const MAX_GENRE_MISSES = 12;
const tagsOf = (m: ReleaseMedia): string[] => [...(m.genres ?? []), ...(m.styles ?? [])];

export default function Digger({ username, configured, radio, initialStyle, mini = false, background = false, snapshot, snapOut, apiRef, onInfo }: {
  username: string; configured: boolean; radio?: RadioProps; initialStyle?: string | null; mini?: boolean;
  /** Copie sans affichage qui continue de jouer pendant que l'auditeur navigue ailleurs. */
  background?: boolean; snapshot?: DiggerSnap | null; snapOut?: MutableRefObject<(() => unknown) | null>;
  apiRef?: MutableRefObject<ParkedApi | null>; onInfo?: (i: ParkedInfo) => void;
}) {
  const t = useT();
  const host = useBackgroundDigger();
  const standalone = !radio && !mini && !background;
  const myKey = `digger:${username}`;
  const snap0Ref = useRef<DiggerSnap | null | undefined>(undefined);
  if (snap0Ref.current === undefined) snap0Ref.current = snapshot ?? (standalone ? ((host?.peek(myKey)?.snapOut.current?.() as DiggerSnap | undefined) ?? null) : null);
  const snap0 = snap0Ref.current;
  const restored = useRef(Boolean(snap0 && snap0.items.length > 0));
  const lang = useLang();
  const [items, setItems] = useState<BacItem[]>(snap0?.items ?? []);
  const [pages, setPages] = useState(snap0?.pages ?? 1);
  const [total, setTotal] = useState(snap0?.total ?? 0);
  const [loading, setLoading] = useState(configured && !restored.current);
  const [loadError, setLoadError] = useState<string | null>(configured ? null : "not_configured");
  const [index, setIndex] = useState(snap0?.index ?? 0);
  const [vIdx, setVIdx] = useState(snap0?.vIdx ?? 0);
  // `index` : le disque affiché (fiche, achat). `playIdx` : le disque dont la vidéo joue. Un disque sans extrait s'affiche sans couper le son.
  const [playIdx, setPlayIdx] = useState(snap0?.playIdx ?? snap0?.index ?? 0);
  const pending = useRef<{ idx: number; auto: boolean } | null>(snap0 ? null : { idx: 0, auto: true });
  const [media, setMedia] = useState<Record<number, MediaState>>(snap0?.media ?? {});
  const [started, setStarted] = useState(Boolean(snap0));
  const [playing, setPlaying] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [skipped, setSkipped] = useState(0);
  const [atEnd, setAtEnd] = useState(false);
  const [digFor, setDigFor] = useState<BacItem | null>(null);
  const [filters, setFilters] = useState<Filters>(snap0 ? snap0.filters : { ...emptyFilters(), tag: initialStyle?.trim() ? [initialStyle.trim()] : [] });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [genreStuck, setGenreStuck] = useState(false);

  const boxRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const startedRef = useRef(Boolean(snap0));
  const resumeRef = useRef<{ videoId: string; t: number } | null>(snap0?.playing && snap0.videoId ? { videoId: snap0.videoId, t: snap0.time } : null);
  const loadedKey = useRef<string | null>(null);
  const pageRef = useRef(snap0?.page ?? 0);
  const fetchingPage = useRef(false);
  const dir = useRef<1 | -1>(1);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const sellerRef = useRef(username);
  const playedRef = useRef<Set<number>>(new Set(snap0?.played ?? []));
  const missRef = useRef(0);
  const radioRef = useRef(radio);
  radioRef.current = radio;
  const state = useRef({ items, index, playIdx, vIdx, media });
  state.current = { items, index, playIdx, vIdx, media };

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
      setItems([]); setIndex(0); setPlayIdx(0); setVIdx(0); pending.current = { idx: 0, auto: true }; setPages(1); setTotal(0); setSkipped(0); setAtEnd(false); setDigFor(null);
      setLoadError(null); setLoading(true); setGenreStuck(false);
      pageRef.current = 0; fetchingPage.current = false; loadedKey.current = null; missRef.current = 0;
      playedRef.current = new Set();
    }
    if (restored.current) {
      restored.current = false; // reprise : l'inventaire et la position sont déjà là
      return;
    }
    void loadPage(1);
  }, [configured, loadPage, username]);

  useEffect(() => {
    if (items.length === 0 || pageRef.current >= pages) return;
    // Tout le bac s'affiche : la suite de l'inventaire se charge page après page (au fil de la lecture sur l'accueil).
    if (mini) {
      if (Math.max(index, playIdx) >= items.length - 8) void loadPage(pageRef.current + 1);
      return;
    }
    if (pageRef.current >= 500) return; // jusqu'à 50 000 disques
    const id = window.setTimeout(() => void loadPage(pageRef.current + 1), 1100);
    return () => window.clearTimeout(id);
  }, [index, playIdx, items.length, pages, loadPage, mini]);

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
    for (const it of [...items.slice(index, index + 3), ...items.slice(playIdx, playIdx + 3)]) void ensureMedia(it.releaseId);
  }, [items, index, playIdx, ensureMedia]);

  // Les genres ne sont pas dans l'inventaire Discogs : on les lit sur la fiche de chaque disque, un par un (sans dépasser la limite de Discogs),
  // en commençant par ceux qui suivent le disque affiché. Les genres du bac se complètent tout seuls.
  // 500 disques analysés par défaut ; si un filtre de genre ou de style est actif, on cherche plus loin (2 000).
  const ENRICH_MAX = needsMedia(filters) ? 2000 : 500;
  useEffect(() => {
    if (mini || background || items.length === 0) return;
    const id = window.setTimeout(() => {
      const m = state.current.media;
      let n = 0;
      for (let k = 0; k < items.length; k++) {
        const it = items[(index + k) % items.length];
        if (m[it.releaseId]) {
          n++;
          continue;
        }
        if (n >= ENRICH_MAX) return;
        void ensureMedia(it.releaseId);
        return;
      }
    }, 1200);
    return () => window.clearTimeout(id);
  }, [items, index, media, mini, background, ensureMedia, ENRICH_MAX]);
  const current = items[index] ?? null;
  const cm = current ? media[current.releaseId] : undefined;
  const videos = cm && typeof cm === "object" ? cm.videos : [];

  // ---------- Navigation ----------
  // auto : enchaînement automatique (fin de vidéo, vidéo cassée) : on repart du disque qui joue et on saute ceux sans extrait.
  // manuel : on affiche le disque demandé, même sans extrait, et le son en cours n'est pas coupé.
  const goRelease = useCallback((delta: 1 | -1, auto = false, from?: number) => {
    const { items: list, index: i, playIdx: pi } = state.current;
    const target = (from ?? (auto ? pi : i)) + delta;
    dir.current = delta;
    if (target < 0) return;
    const r = radioRef.current;
    if (r && delta === 1 && playedRef.current.size >= r.perCrate) return r.onNext("played");
    if (target >= list.length) return r ? r.onNext(playedRef.current.size > 0 ? "played" : "error") : setAtEnd(true);
    setAtEnd(false);
    pending.current = { idx: target, auto };
    setIndex(target);
  }, []);

  const jumpTo = useCallback((target: number) => {
    const { items: list } = state.current;
    if (target < 0 || target >= list.length) return;
    dir.current = 1;
    setAtEnd(false);
    pending.current = { idx: target, auto: false };
    setIndex(target);
  }, []);

  // Piste suivante / précédente : d'abord dans les vidéos du disque qui joue, sinon on passe au disque voisin.
  const goVideo = useCallback(
    (delta: 1 | -1, auto = false) => {
      const { items: list, playIdx: pi, vIdx: v, media: m } = state.current;
      const cur = list[pi];
      const mm = cur ? m[cur.releaseId] : undefined;
      const count = mm && typeof mm === "object" ? mm.videos.length : 0;
      const target = v + delta;
      if (target >= 0 && target < count) {
        setIndex(pi);
        return setVIdx(target);
      }
      goRelease(delta, auto);
    },
    [goRelease],
  );

  // Dès que le disque visé est connu : il joue (filtres et extrait ok), sinon il est sauté (auto, ou hors filtres) ou simplement affiché.
  useEffect(() => {
    const p = pending.current;
    if (!p || p.idx !== index || !current) return;
    // Hors filtres d'après l'inventaire (format, année, prix, état) : on passe, sans rien charger.
    if (!matchesItem(current, filters)) {
      goRelease(dir.current, p.auto, index);
      return;
    }
    if (!cm || cm === "loading") return;
    const noVideo = cm === "error" || cm.videos.length === 0;
    if (noVideo) {
      if (p.auto) {
        setSkipped((s) => s + 1);
        goRelease(dir.current, true, index);
      } else pending.current = null;
      return;
    }
    if (!matchesMedia(cm, filters)) {
      if (missRef.current >= MAX_GENRE_MISSES) {
        pending.current = null;
        setGenreStuck(true);
        radioRef.current?.onNext(playedRef.current.size > 0 ? "played" : "error");
        return;
      }
      missRef.current += 1;
      goRelease(dir.current, p.auto, index);
      return;
    }
    missRef.current = 0;
    setGenreStuck(false);
    pending.current = null;
    setPlayIdx(index);
    setVIdx(0);
  }, [index, current, cm, filters, goRelease]);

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
      if (radioRef.current) goRelease(1, true); // radio : un extrait par disque
      else goVideo(1, true);
    },
    broken: () => {
      setSkipped((s) => s + 1);
      goVideo(dir.current, true);
    },
  };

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
              const cur = state.current.items[state.current.playIdx];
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
  const playRec = items[playIdx] ?? null;
  const pm = playRec ? media[playRec.releaseId] : undefined;
  const pvideos = pm && typeof pm === "object" ? pm.videos : [];
  const videoId = playRec && pvideos[vIdx] ? pvideos[vIdx].id : null;
  const viewingPlaying = index === playIdx;
  // Reprise / mise en arrière-plan : voir BackgroundDigger.
  const timeRef = useRef(snap0?.time ?? 0);
  const [prog, setProg] = useState({ t: 0, d: 0 });
  const progRef = useRef(prog);
  progRef.current = prog;
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      try {
        const tm = Math.floor(playerRef.current?.getCurrentTime?.() ?? 0);
        const d = Math.floor(playerRef.current?.getDuration?.() ?? 0);
        setProg((p) => (p.t === tm && p.d === d ? p : { t: tm, d }));
      } catch {
        /* ignoré */
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [playing]);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      try {
        const v = playerRef.current?.getCurrentTime?.();
        if (typeof v === "number") timeRef.current = Math.floor(v);
      } catch {
        /* ignoré */
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [playing]);
  const getSnap = (): DiggerSnap => {
    let time = timeRef.current;
    try {
      const live = playerRef.current?.getCurrentTime?.();
      if (typeof live === "number") time = Math.floor(live);
    } catch {
      /* position inconnue : dernière valeur connue */
    }
    const loaded: Record<number, ReleaseMedia> = {};
    for (const [k, v] of Object.entries(media)) if (v && typeof v === "object") loaded[Number(k)] = v;
    return { username, items, index, playIdx, vIdx, media: loaded, pages, total, page: pageRef.current, filters, played: [...playedRef.current], playing, videoId, time };
  };
  const ownSnap = useRef<(() => unknown) | null>(null);
  const snapRef = snapOut ?? ownSnap;
  snapRef.current = getSnap;
  const hostRef = useRef(host);
  hostRef.current = host;
  useEffect(() => {
    if (!standalone) return;
    // On arrive sur la page : la copie en arrière-plan (si c'est le même bac) s'efface, l'autre aussi.
    if (hostRef.current?.peek(myKey)) hostRef.current.release(myKey);
    else hostRef.current?.releaseOthers(myKey);
    return () => {
      const snap = ownSnap.current?.() as DiggerSnap | undefined;
      if (!snap || !snap.playing || !snap.videoId) return;
      const frozen = snap;
      hostRef.current?.park({
        key: myKey,
        label: `Digger · ${username}`,
        href: `/digger/${encodeURIComponent(username)}`,
        snapOut: { current: () => frozen },
        render: (l) => <Digger username={username} configured={configured} background snapshot={frozen} snapOut={l.snapOut} apiRef={l.apiRef} onInfo={l.onInfo} />,
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standalone, myKey]);
  useEffect(() => {
    if (apiRef)
      apiRef.current = {
        toggle: togglePlay,
        next: () => goRelease(1, true),
        prev: () => goRelease(-1),
        gotoTrack: (i) => { setIndex(state.current.playIdx); setVIdx(i); },
        seek: (sec) => { try { playerRef.current?.seekTo?.(sec, true); setProg({ t: sec, d: progRef.current.d }); } catch { /* ignoré */ } },
      };
  });
  useEffect(() => {
    if (!playerReady || !videoId || !playRec) return;
    const key = `${playRec.releaseId}:${videoId}`;
    if (loadedKey.current === key) return;
    loadedKey.current = key;
    timeRef.current = 0;
    try {
      const rs = resumeRef.current;
      resumeRef.current = null;
      if (rs && rs.videoId === videoId) playerRef.current.loadVideoById({ videoId, startSeconds: rs.t });
      else if (startedRef.current) playerRef.current.loadVideoById(videoId);
      else playerRef.current.cueVideoById(videoId);
    } catch {
      /* lecteur pas prêt : l'effet repartira au prochain changement */
    }
  }, [playerReady, videoId, playRec]);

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

  // ---------- Clavier et balayage ----------
  useEffect(() => {
    if (mini || background) return; // sur l'accueil, les flèches du clavier gardent leur rôle de défilement de la page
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
  }, [goRelease, goVideo, track, mini, background]);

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
  const counts = useMemo(() => facetCounts(items, media, filters), [items, media, filters]);
  function toggleFilter(k: FacetKey, v: string) {
    missRef.current = 0;
    setGenreStuck(false);
    setFilters((f) => ({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] }));
  }
  function clearFilters() {
    missRef.current = 0;
    setGenreStuck(false);
    setFilters(emptyFilters());
  }
  const cur0 = items[0]?.currency ?? "EUR";
  const priceLabel = (v: string) => {
    const f = (n: number) => money(n, cur0, lang)?.replace(/[,.]00\b/, "") ?? String(n);
    if (v === "0-5") return t(`Moins de ${f(5)}`, `Under ${f(5)}`);
    if (v === "40+") return t(`Plus de ${f(40)}`, `Over ${f(40)}`);
    const [lo, hi] = v.split("-").map(Number);
    return `${f(lo)} – ${f(hi)}`;
  };
  const rareLabel = (v: string) => (v === "few" ? t("Peu de collectionneurs", "Few collectors") : v === "wanted" ? t("Très recherché", "Highly wanted") : t("Rare et recherché", "Rare and wanted"));
  const facetLabel = (k: FacetKey, v: string) => (k === "price" ? priceLabel(v) : k === "rare" ? rareLabel(v) : v);
  const facetTitles: Record<string, [string, string]> = { genre: ["Genre", "Genre"], style: ["Style", "Style"], format: ["Format", "Format"], desc: ["Description du format", "Format description"], year: ["Année", "Year"], price: ["Gamme de prix", "Price range"], cond: ["État", "Condition"], rare: ["Rareté", "Rarity"] };
  const filterGroups: FilterGroup[] = FACETS.map((k) => {
    const list = [...counts[k].entries()];
    for (const sv of filters[k]) if (!list.some(([v]) => v === sv)) list.push([sv, 0]);
    const entries: [string, number][] =
      k === "rare" ? ["both", "wanted", "few"].map((rv) => [rv, counts[k].get(rv) ?? 0] as [string, number]).filter(([rv, n]) => n > 0 || filters[k].includes(rv))
      : k === "price" ? PRICE_BUCKETS.map((bk) => [bk, counts[k].get(bk) ?? 0] as [string, number]).filter(([bk, n]) => n > 0 || filters[k].includes(bk))
      : k === "year" ? list.sort((x, y) => Number(y[0]) - Number(x[0]))
      : list.sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
    return { key: k, title: t(...facetTitles[k]), entries, selected: filters[k], defaultOpen: k === "genre" || k === "style" || k === "format" || k === "rare" };
  });
  const activeChips: [FacetKey, string][] = [...FACETS.flatMap((k) => filters[k].map((v) => [k, v] as [FacetKey, string])), ...filters.tag.map((v) => ["tag", v] as [FacetKey, string])];
  const analysed = Object.values(media).filter((m) => m && typeof m === "object").length;
  const filtering = filterCount(filters) > 0;
  // Avec des filtres, le bac ne contient que les disques qui correspondent (pour genre et style : ceux déjà analysés).
  const isShown = (it: BacItem, i: number) => !filtering || i === index || i === playIdx || verdict(it, media[it.releaseId], filters) === "yes";
  const shownCount = useMemo(() => (filtering ? items.filter((it) => verdict(it, media[it.releaseId], filters) === "yes").length : items.length), [items, media, filters, filtering]);
  const grandTotal = total || items.length;
  const loadingMore = !loadError && items.length < grandTotal && pageRef.current < 500;
  const analysing = needsMedia(filters) && analysed < Math.min(grandTotal, ENRICH_MAX);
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
  const lastScrolled = useRef(index);
  useEffect(() => {
    // Pas de défilement automatique pendant que le bac se remplit : seulement quand l'utilisateur change de disque.
    if (lastScrolled.current === index) return;
    lastScrolled.current = index;
    const box = crateRef.current;
    const row = box?.querySelector<HTMLElement>(`[data-i="${index}"]`) ?? undefined;
    if (!box || !row) return;
    const top = row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2;
    box.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, [index]);

  // Wantlist : marche sur tous les bacs, enregistrés ou non (le lien d'achat et la vidéo trouvée sont gardés pour la playlist).
  const favVideo = viewingPlaying ? videoId : cm && typeof cm === "object" ? cm.videos[0]?.id ?? null : null;
  const favItem = (it: BacItem, video: string | null): FavInput => ({
        kind: "record",
        ref: it.url || `discogs:${it.releaseId}`,
        title: `${it.artist} — ${it.title}`,
        subtitle: `Digger · ${username}`,
        url: it.url,
        price: it.price ?? null,
        releaseId: it.releaseId,
        videoId: video,
        seller: username,
  });
  const favFor = (it: BacItem, video: string | null) => <FavoriteButton variant="icon" item={favItem(it, video)} />;
  // Sur mobile, le ♡ du disque en cours est aussi dans la barre du bas.
  const setBarFav = useBarFav();
  const barKey = current ? `${current.url}|${favVideo ?? ""}` : "";
  useEffect(() => {
    if (!standalone && !radio) return;
    setBarFav(current ? favItem(current, favVideo) : null);
    return () => setBarFav(null);
  }, [barKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const infoKey = `${playing}|${prog.t}|${prog.d}|${vIdx}|${playIdx}|${pvideos.length}|${videoId ?? ""}`;
  useEffect(() => {
    if (!onInfo) return;
    const queue: { artist: string; title: string }[] = [];
    for (let i = playIdx + 1; i < items.length && queue.length < 4; i++) if (isShown(items[i], i)) queue.push({ artist: items[i].artist, title: items[i].title });
    onInfo({
      playing,
      title: playRec?.title ?? "",
      artist: playRec?.artist ?? "",
      time: prog.t,
      duration: prog.d,
      tracks: pvideos.map((v) => v.title),
      vIdx,
      queue,
      buyUrl: playRec?.url ?? null,
      price: playRec ? money(playRec.price, playRec.currency, lang) : null,
      fav: playRec ? favItem(playRec, videoId) : null,
    });
  }, [infoKey, playRec, onInfo]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowVideo = (it: BacItem) => {
    const m = media[it.releaseId];
    return m && typeof m === "object" ? m.videos[0]?.id ?? null : null;
  };

  if (background) return <div ref={boxRef} style={{ width: 320, height: 180 }} />;

  const shownNo = new Map<number, number>();
  { let n = 0; items.forEach((it, i) => { if (isShown(it, i)) shownNo.set(i, ++n); }); }
  if (!mini && !background) {
    const trackName = !viewingPlaying && cm && typeof cm === "object" && cm.videos.length === 0 ? t("Pas d'extrait trouvé en ligne · la lecture continue", "No preview found online · playback continues") : viewingPlaying ? videos[vIdx]?.title || (cm === "loading" || !cm ? t("Chargement…", "Loading…") : "") : cm === "loading" || !cm ? t("Chargement…", "Loading…") : "";
    const details = [current?.artist, current?.condition, cm && typeof cm === "object" && cm.have != null && cm.want != null ? `Have ${cm.have.toLocaleString()} · Want ${cm.want.toLocaleString()}` : null].filter(Boolean).join(" · ");
    return (
      <div className="dp">
        <BackButton fallback="/digger" />
        <header className="dp-head">
          <div className="dp-head-text">
            <h1 className="dp-title">{t("Le bac de", "The crate of")} {username}</h1>
          </div>
          {hasStage && standalone && <FollowSeller seller={username} />}
        </header>

        {loading && <p className="muted">{t("Chargement du bac…", "Loading the crate…")}</p>}
        {loadError && <p className="error">{errorText[loadError] ?? errorText.unavailable}</p>}
        {!loading && !loadError && items.length === 0 && <p className="muted">{t("Aucun disque en vente pour ce vendeur.", "No records for sale from this seller.")}</p>}

        <div className="dp-stage" style={hasStage ? undefined : { display: "none" }}>
          <div className="dp-main">
            <div className="dp-player" ref={boxRef}>
              {consent !== "yes" && (
                <div className="consent-gate">
                  <p>{t("Pour écouter les extraits, autorise le lecteur YouTube (cookies possibles, ton adresse IP lui est transmise).", "To listen to the previews, allow the YouTube player (cookies possible, your IP address is sent to it).")}</p>
                  <button type="button" className="btn" onClick={acceptMedia} disabled={!consentReady}>{t("Autoriser le lecteur YouTube", "Allow the YouTube player")}</button>
                </div>
              )}
            </div>
            {consent === "yes" && (
              <div className="dp-bar" role="group" aria-label={t("Commandes de lecture", "Playback controls")}>
                <button type="button" className="dp-ctl" onClick={() => goRelease(-1)} aria-label={t("Disque précédent", "Previous record")} title={t("Disque précédent", "Previous record")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9.5 12z" /></svg></button>
                <button type="button" className="dp-ctl dp-ctl-sm" onClick={() => goVideo(-1)} aria-label={t("Piste précédente", "Previous track")} title={t("Piste précédente", "Previous track")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
                <button type="button" className="dp-ctl dp-play" onClick={() => (started ? togglePlay() : start())} disabled={!started && !videoId} aria-label={started && playing ? t("Pause", "Pause") : t("Lecture", "Play")}>{started && playing ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15L19.5 12z" /></svg>}</button>
                <button type="button" className="dp-ctl dp-ctl-sm" onClick={() => { track("skip"); goVideo(1); }} aria-label={t("Piste suivante", "Next track")} title={t("Piste suivante", "Next track")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
                <button type="button" className="dp-ctl" onClick={() => { track("skip"); goRelease(1); }} aria-label={t("Disque suivant", "Next record")} title={t("Disque suivant", "Next record")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5l10.5 7L4 19z" /></svg></button>
                <div className="digger-prog">
                  <input type="range" disabled={prog.d <= 0} min={0} max={Math.max(1, prog.d)} step={1} value={Math.min(prog.t, Math.max(1, prog.d))} onChange={(e) => { const x = Number(e.target.value); try { playerRef.current?.seekTo?.(x, true); } catch { /* ignoré */ } setProg((p) => ({ ...p, t: x })); }} style={{ ["--p" as string]: `${(prog.t / Math.max(1, prog.d)) * 100}%` }} aria-label={t("Progression", "Progress")} />
                  <span>{Math.floor(prog.t / 60)}:{String(prog.t % 60).padStart(2, "0")} / {Math.floor(prog.d / 60)}:{String(prog.d % 60).padStart(2, "0")}</span>
                </div>
              </div>
            )}
            {current && (
              <div className="dp-card" onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={onTouchEnd}>
                <div className="dp-tracks" role="tablist" aria-label={t("Pistes du disque", "Tracks of the record")}>
                  {(viewingPlaying ? videos : []).map((v, i) => (
                    <div key={v.id} className="dp-track">
                      <button className={`digger-seg${i === vIdx ? " on" : ""}${i < vIdx ? " done" : ""}`} onClick={() => setVIdx(i)} title={v.title} aria-label={v.title || `${t("Piste", "Track")} ${i + 1}`} />
                      <button type="button" className={`dp-track-n${i === vIdx ? " on" : ""}`} onClick={() => setVIdx(i)} aria-label={`${t("Piste", "Track")} ${i + 1}`}>{i + 1}</button>
                    </div>
                  ))}
                </div>
                <div className="dp-top">
                  <p className="mono-label dp-kicker">{trackName ?? ""}</p>
                  <div className="dp-mini">
                    {favFor(current, favVideo)}
                    <PlaylistPicker item={favItem(current, favVideo)} />
                  </div>
                </div>
                <div className="dp-line">
                  <h2 className="dp-name">{current.title}</h2>
                  <span className="dp-buyline">
                    <a className="dp-cart" href={current.url} target="_blank" rel="noopener noreferrer" onClick={() => track("buy_click")} aria-label={t("Acheter chez le vendeur, sur Discogs (nouvel onglet)", "Buy from the seller, on Discogs (new tab)")} title={t("Acheter sur Discogs", "Buy on Discogs")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.2l2.3 10.5h9.6l2-7.5H6.6M9.5 19.2a1.2 1.2 0 1 0 0 .01M16.5 19.2a1.2 1.2 0 1 0 0 .01" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg></a>
                    {price && <strong className="dp-price">{price}</strong>}
                  </span>
                </div>
                <p className="dp-sub">{details}</p>
                <button type="button" className="dp-more" onClick={() => setDigFor(current)}>{t("Détails sur ce disque", "Details on this record")}</button>
                {skipped > 0 && <p className="hint">{t(`${skipped} disque(s) ou piste(s) sans extrait lisible ont été sautés.`, `${skipped} record(s) or track(s) without a playable preview were skipped.`)}</p>}
                {atEnd && <p className="hint">{t("Tu es au bout du bac.", "You've reached the end of the crate.")}</p>}
              </div>
            )}
          </div>

          <aside className="dp-crate" aria-label={t("Le bac", "The crate")}>
            {hasStage && loadingMore && (
              <VinylProgress value={items.length} max={grandTotal} label={t("Ajout des disques au bac", "Adding records to the crate")} />
            )}
            {hasStage && analysing && (
              <VinylProgress value={analysed} max={Math.min(grandTotal, ENRICH_MAX)} label={t("Analyse des genres et styles", "Reading genres and styles")} />
            )}
            <div className="dp-toolbar">
              <h3 className="mono-label">{t("Dans le bac", "In the crate")} · {shownCount.toLocaleString()}</h3>
              <button type="button" className={`chip dp-filter${filterCount(filters) > 0 ? " is-selected" : ""}`} onClick={() => setFiltersOpen(true)}>
                <FilterIcon /> {t("Filtres", "Filters")}{filterCount(filters) > 0 && <b>{filterCount(filters)}</b>}
              </button>
            </div>
            {filterCount(filters) > 0 && (
              <div className="digger-filterbar" role="group" aria-label={t("Filtres actifs", "Active filters")}>
                {activeChips.map(([k, v]) => (
                  <button key={`${k}:${v}`} className="chip is-selected" onClick={() => toggleFilter(k, v)} aria-label={`${t("Retirer", "Remove")} ${facetLabel(k, v)}`}>{facetLabel(k, v)} ✕</button>
                ))}
                <button className="chip" onClick={clearFilters}>{t("Tout effacer", "Clear all")}</button>
              </div>
            )}
            {filterCount(filters) > 0 && genreStuck && <p className="hint">{t("Pas d'autre disque correspondant aux filtres dans la suite de ce bac pour l'instant.", "No more records matching the filters further down this crate for now.")}</p>}
            <BacFilters open={filtersOpen} onClose={() => setFiltersOpen(false)} groups={filterGroups} onToggle={(k, v) => toggleFilter(k as FacetKey, v)} onClear={clearFilters} label={(k, v) => facetLabel(k as FacetKey, v)} note={t(`Genre, style et rareté : lus sur ${analysed} disques sur ${total || items.length}, la liste se complète toute seule.`, `Genre, style and rarity: read from ${analysed} of ${total || items.length} records, the list fills in on its own.`)} />
            <ol className="dp-list" ref={crateRef}>
              {items.map((it, i) => {
                if (!isShown(it, i)) return null;
                const pr = money(it.price, it.currency, lang);
                return (
                  <li key={it.listingId} data-i={i} className={i === index ? "on" : ""}>
                    <button type="button" className="dp-row" onClick={() => jumpTo(i)}>
                      <span className="dp-n">{i === playIdx ? (playing ? <i className="eq" aria-hidden><b /><b /><b /></i> : "▶") : (shownNo.get(i) ?? i + 1)}</span>
                      <span className="dp-t"><strong>{it.title}</strong><em>{it.artist}</em></span>
                      <span className="dp-p">{pr ?? ""}</span>
                    </button>
                    <a className="dp-cart dp-cart-row" href={it.url} target="_blank" rel="noopener noreferrer" onClick={() => track("buy_click")} aria-label={`${t("Acheter", "Buy")} ${it.title}`} title={t("Acheter sur Discogs", "Buy on Discogs")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.2l2.3 10.5h9.6l2-7.5H6.6M9.5 19.2a1.2 1.2 0 1 0 0 .01M16.5 19.2a1.2 1.2 0 1 0 0 .01" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg></a>
                    <span className="dp-fav">{favFor(it, rowVideo(it))}</span>
                  </li>
                );
              })}
            </ol>
          </aside>
        </div>

        {digFor && <DigPanel listingId={digFor.listingId} artist={digFor.artist} title={digFor.title} seller={username} onClose={() => setDigFor(null)} />}
        <p className="dp-legal">{t("Les extraits viennent de YouTube (liens renseignés sur Discogs) et ne sont pas disponibles pour tous les disques. Disponibilité et prix : voir l'annonce Discogs.", "Previews come from YouTube (links listed on Discogs) and are not available for every record. Availability and price: see the Discogs listing.")}</p>
      </div>
    );
  }

  return (
    <div className={`digger${mini ? " digger-mini" : ""}`}>
      {!mini && !background && <BackButton fallback="/digger" />}
      <header className="digger-top">
        <div>
          {mini ? <h3 className="digger-mini-title">{t("Le bac de", "The crate of")} {username}</h3> : <h1 className="display">{t("Le bac de", "The crate of")} {username}</h1>}
          {hasStage && <p className="sub">{filtering ? `${shownCount.toLocaleString()} ${t("correspondent aux filtres, sur", "match the filters, out of")} ${grandTotal.toLocaleString()}` : `${grandTotal.toLocaleString()} ${t("disques en vente", "records for sale")}`}</p>}
        </div>
        {hasStage && (
          <div className="digger-meta">
            {standalone && <FollowSeller seller={username} />}
            <span>{index + 1} / {total || items.length}</span>
          </div>
        )}
      </header>

      {hasStage && (
        <div className="digger-filterbar" role="group" aria-label={t("Filtres du bac", "Crate filters")}>
          <button className={`chip${filterCount(filters) > 0 ? " is-selected" : ""}`} onClick={() => setFiltersOpen(true)}>
            <FilterIcon /> {t("Filtres", "Filters")}{filterCount(filters) > 0 && <b>{filterCount(filters)}</b>}
          </button>
          {activeChips.map(([k, v]) => (
            <button key={`${k}:${v}`} className="chip is-selected" onClick={() => toggleFilter(k, v)} aria-label={`${t("Retirer", "Remove")} ${facetLabel(k, v)}`}>{facetLabel(k, v)} ✕</button>
          ))}
          {filterCount(filters) > 0 && <button className="chip" onClick={clearFilters}>{t("Tout effacer", "Clear all")}</button>}
        </div>
      )}
      {hasStage && loadingMore && (
        <VinylProgress value={items.length} max={grandTotal} label={t("Ajout des disques au bac", "Adding records to the crate")} />
      )}
      {hasStage && analysing && (
        <VinylProgress value={analysed} max={Math.min(grandTotal, ENRICH_MAX)} label={t("Analyse des genres et styles", "Reading genres and styles")} />
      )}
      {filterCount(filters) > 0 && genreStuck && <p className="hint">{t("Pas d'autre disque correspondant aux filtres dans la suite de ce bac pour l'instant.", "No more records matching the filters further down this crate for now.")}</p>}
      <BacFilters open={filtersOpen} onClose={() => setFiltersOpen(false)} groups={filterGroups} onToggle={(k, v) => toggleFilter(k as FacetKey, v)} onClear={clearFilters} label={(k, v) => facetLabel(k as FacetKey, v)} note={t(`Genre, style et rareté : lus sur ${analysed} disques sur ${total || items.length}, la liste se complète toute seule.`, `Genre, style and rarity: read from ${analysed} of ${total || items.length} records, the list fills in on its own.`)} />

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
            {consent === "yes" && current && (
              <>
                <button type="button" className="digger-arrow digger-arrow-l" onClick={() => goRelease(-1)} aria-label={t("Disque précédent", "Previous record")}>‹</button>
                <button type="button" className="digger-arrow digger-arrow-r" onClick={() => { track("skip"); goRelease(1); }} aria-label={t("Disque suivant", "Next record")}>›</button>
              </>
            )}
            {consent === "yes" && !started && (
              <button className="digger-start" onClick={start} disabled={!videoId} aria-label={t("Lancer l'écoute", "Start listening")}>
                <span className="digger-start-disc" aria-hidden />
                <span>{videoId ? `▶ ${t("Lancer l'écoute", "Start listening")}` : t("Recherche d'un extrait…", "Looking for a preview…")}</span>
              </button>
            )}
          </div>

          {consent === "yes" && started && prog.d > 0 && (
            <div className="digger-prog">
              <input type="range" min={0} max={Math.max(1, prog.d)} step={1} value={Math.min(prog.t, Math.max(1, prog.d))} onChange={(e) => { const x = Number(e.target.value); try { playerRef.current?.seekTo?.(x, true); } catch { /* ignoré */ } setProg((p) => ({ ...p, t: x })); }} style={{ ["--p" as string]: `${(prog.t / Math.max(1, prog.d)) * 100}%` }} aria-label={t("Progression", "Progress")} />
              <span>{Math.floor(prog.t / 60)}:{String(prog.t % 60).padStart(2, "0")} / {Math.floor(prog.d / 60)}:{String(prog.d % 60).padStart(2, "0")}</span>
            </div>
          )}

          {current && (
            <div className="digger-card" onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={onTouchEnd}>
              <div className="digger-segs" role="tablist" aria-label={t("Pistes du disque", "Tracks of the record")}>
                {(viewingPlaying ? videos : []).map((v, i) => (
                  <button key={v.id} className={`digger-seg${i === vIdx ? " on" : ""}${i < vIdx ? " done" : ""}`} onClick={() => setVIdx(i)} title={v.title} aria-label={v.title || `${t("Piste", "Track")} ${i + 1}`} />
                ))}
              </div>
              <p className="digger-track">{!viewingPlaying && cm && typeof cm === "object" && cm.videos.length === 0 ? t("Pas d'extrait trouvé en ligne · la lecture continue", "No preview found online · playback continues") : viewingPlaying ? videos[vIdx]?.title || (cm === "loading" || !cm ? t("Chargement…", "Loading…") : "") : cm === "loading" || !cm ? t("Chargement…", "Loading…") : ""}</p>
              <div className="digger-head">
                <div className="digger-head-text">
                  <h2 className="digger-title">{current.title}</h2>
                  <p className="digger-details">{[current.artist, mini ? price : null, current.condition, cm && typeof cm === "object" && cm.have != null && cm.want != null ? `Have ${cm.have.toLocaleString()} · Want ${cm.want.toLocaleString()}` : null].filter(Boolean).join(" · ")}</p>
                </div>
                {!mini && price && <strong className="digger-head-price">{price}</strong>}
                {mini && (
                  <div className="digger-head-actions">
                    {favFor(current, favVideo)}
                    <PlaylistPicker item={favItem(current, favVideo)} />
                  </div>
                )}
              </div>

              {!mini && (
                <>
                  <div className="digger-actions">
                    <a className="btn digger-buy" href={current.url} target="_blank" rel="noopener noreferrer" onClick={() => track("buy_click")} aria-label={t("Acheter chez le vendeur, sur Discogs (nouvel onglet)", "Buy from the seller, on Discogs (new tab)")}>{t("Acheter", "Buy")}</a>
                    <DiscogsLink releaseId={current.releaseId} url={current.url} label={t("Voir sur Discogs", "See on Discogs")} />
                    {favFor(current, favVideo)}
                    <PlaylistPicker item={favItem(current, favVideo)} />
                  </div>
                  <button type="button" className="digger-more" onClick={() => setDigFor(current)}>{t("Détails sur ce disque", "Details on this record")}</button>
                  <div className="digger-controls digger-controls-extra digger-controls-desk">{controls}</div>
                </>
              )}

              {mini && (
                <>
              <div className="digger-controls digger-controls-card">
                <button className="digger-ctl" onClick={() => goRelease(-1)} aria-label={t("Disque précédent", "Previous record")}>◀</button>
                <a className="btn digger-buy" href={current.url} target="_blank" rel="noopener noreferrer" onClick={() => track("buy_click")} aria-label={t("Acheter chez le vendeur, sur Discogs (nouvel onglet)", "Buy from the seller, on Discogs (new tab)")}>{t("Acheter chez le vendeur", "Buy from the seller")}</a>
                <button className="digger-ctl" onClick={() => { track("skip"); goRelease(1); }} aria-label={t("Disque suivant", "Next record")}>▶</button>
              </div>
              <div className="digger-controls digger-controls-extra">{controls}</div>

              <p className="hint digger-buy-note">{t("« Acheter » ouvre l'annonce du vendeur sur Discogs.", "“Buy” opens the seller's listing on Discogs.")}</p>
                </>
              )}
              {skipped > 0 && <p className="hint">{t(`${skipped} disque(s) ou piste(s) sans extrait lisible ont été sautés.`, `${skipped} record(s) or track(s) without a playable preview were skipped.`)}</p>}
              {atEnd && <p className="hint">{t("Tu es au bout du bac.", "You've reached the end of the crate.")}</p>}
            </div>
          )}
        </div>

        <aside className="digger-crate" aria-label={t("Le bac", "The crate")}>
          <h3 className="digger-crate-title">{t("Dans le bac", "In the crate")} · {shownCount.toLocaleString()}</h3>
          <ol className="digger-crate-list" ref={crateRef}>
            {items.map((it, i) => {
              if (!isShown(it, i)) return null;
              const pr = money(it.price, it.currency, lang);
              return (
                <li key={it.listingId} data-i={i} className={i === index ? "on" : i < index ? "done" : ""}>
                  <button className="row-main" onClick={() => jumpTo(i)}>
                    <span className="n">{i === playIdx ? (playing ? <i className="eq" aria-hidden><b /><b /><b /></i> : "▶") : "⠿"}</span>
                    <span className="t"><strong>{it.title}</strong><em>{it.artist}</em></span>
                  </button>
                  <DiscogsLink releaseId={it.releaseId} url={it.url} className="dg-sm" label={t("Voir sur Discogs", "See on Discogs")} />
                  {favFor(it, rowVideo(it))}
                  {pr ? <button className="row-price p" onClick={() => jumpTo(i)} tabIndex={-1} aria-hidden>{pr}</button> : <span className="row-price" />}
                </li>
              );
            })}
          </ol>
        </aside>
      </div>

      {mini && current && (
        <div className="digger-buybar">
          <div className="digger-controls digger-controls-bar">{controls}</div>
          <div className="digger-buybar-info">
            <strong>{current.artist}</strong>
            <span>{current.title}</span>
          </div>
          <a className="btn digger-buy digger-buy-bar" href={current.url} target="_blank" rel="noopener noreferrer" onClick={() => track("buy_click")} aria-label={t("Acheter chez le vendeur, sur Discogs (nouvel onglet)", "Buy from the seller, on Discogs (new tab)")}>
            {t("Acheter", "Buy")}{price ? ` · ${price}` : ""}
          </a>
          <button type="button" className="btn-ghost digger-dig" onClick={() => setDigFor(current)}><SearchIcon /> {t("Détails sur ce disque", "Details on this record")}</button>
        </div>
      )}
      {digFor && <DigPanel listingId={digFor.listingId} artist={digFor.artist} title={digFor.title} seller={username} onClose={() => setDigFor(null)} />}

      <footer className="digger-legal">
        <p>{t("Les extraits viennent de YouTube (liens renseignés sur Discogs) et ne sont pas disponibles pour tous les disques. Disponibilité et prix : voir l'annonce Discogs.", "Previews come from YouTube (links listed on Discogs) and are not available for every record. Availability and price: see the Discogs listing.")}</p>
      </footer>
    </div>
  );
}
