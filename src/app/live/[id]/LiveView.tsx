"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import FollowButton from "@/components/FollowButton";
import BackButton from "@/components/BackButton";
import { useDiscogsOwned } from "@/components/DiscogsConnect";
import { parseReleaseId } from "@/lib/swap";
import { PinIcon } from "@/components/Icons";
import FavoriteButton from "@/components/FavoriteButton";
import { trackImpact } from "@/lib/impact";
import { getSupabase } from "@/lib/supabase";
import type { Dj, Live, Track } from "@/lib/types";
import { youtubeEmbedUrl } from "@/lib/youtube";
import { useConsent } from "@/lib/consent";
import { PlayerSlot, useGlobalPlayer, type PlayerSource } from "@/components/GlobalPlayer";
import { safeHttpsUrl } from "@/lib/urls";
import { formatDate, formatPrice } from "@/lib/format";
import CartIcon from "@/components/CartIcon";
import { useLang } from "@/lib/i18n";
import { makeT } from "@/lib/lang";

type Props = {
  initialLive: Live;
  dj: Dj | null;
  initialTracks: Track[];
};

export default function LiveView({ initialLive, dj, initialTracks }: Props) {
  const lang = useLang();
  const t = makeT(lang);
  const [live, setLive] = useState<Live>(initialLive);
  const [tracks, setTracks] = useState<Track[]>(initialTracks);
  const [connected, setConnected] = useState(false);
  const liveId = initialLive.id;
  const { consent } = useConsent();
  const owned = useDiscogsOwned();

  // Impact pour le DJ : une vue par session de navigation, avec le consentement uniquement (aucun identifiant).
  useEffect(() => {
    if (consent !== "yes") return;
    try {
      const k = `bt_view_${liveId}`;
      if (window.sessionStorage.getItem(k)) return;
      window.sessionStorage.setItem(k, "1");
    } catch {
      /* stockage indisponible : on compte quand même */
    }
    trackImpact("live", liveId, "view");
  }, [consent, liveId]);
  const playerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [moreBelow, setMoreBelow] = useState(false);

  const refresh = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const [l, tr] = await Promise.all([
      sb.from("lives").select("*").eq("id", liveId).single(),
      sb.from("tracklist").select("*").eq("live_id", liveId).order("position"),
    ]);
    if (l.data) setLive(l.data as Live);
    if (tr.data) setTracks(tr.data as Track[]);
  }, [liveId]);

  // Temps réel : le clic "Next" du DJ arrive ici instantanément.
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    const channel = sb
      .channel(`live-${liveId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "lives", filter: `id=eq.${liveId}` },
        (payload) => setLive((prev) => ({ ...prev, ...(payload.new as Live) })),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tracklist", filter: `live_id=eq.${liveId}` },
        () => void refresh(),
      )
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") void refresh();
      });
    return () => {
      void sb.removeChannel(channel);
    };
  }, [liveId, refresh]);

  // Filet de sécurité : si la connexion temps réel tombe, on interroge toutes les 5 s.
  useEffect(() => {
    if (connected) return;
    const timer = setInterval(() => void refresh(), 5000);
    return () => clearInterval(timer);
  }, [connected, refresh]);

  // Live terminé : plus de disque « en cours », toute la tracklist passe dans la liste du replay.
  const current = live.status === "termine" ? null : (tracks.find((x) => x.position === live.current_index) ?? null);
  const currentRank = current ? tracks.findIndex((x) => x.id === current.id) + 1 : 0;

  // Seuls les disques déjà passés sont listés : le disque en cours n'apparaît que dans sa carte,
  // et rejoint la liste dès que le DJ passe au suivant (le live terminé montre tout).
  const played = useMemo(() => {
    const list =
      live.status === "termine"
        ? tracks
        : tracks.filter((x) => live.current_index > 0 && x.position < live.current_index);
    // Live terminé : ordre chronologique pour suivre le replay ; sinon le dernier disque en premier.
    return live.status === "termine" ? list : [...list].reverse();
  }, [tracks, live.status, live.current_index]);

  const isReplay = live.status === "termine";

  // La flèche « vers le bas » n'apparaît que s'il reste des disques hors de vue dans la liste.
  const measureList = useCallback(() => {
    const el = listRef.current;
    setMoreBelow(Boolean(el && el.scrollHeight - el.scrollTop - el.clientHeight > 8));
  }, []);
  useEffect(() => {
    measureList();
    window.addEventListener("resize", measureList);
    return () => window.removeEventListener("resize", measureList);
  }, [measureList, played.length, current?.id]);
  const embed = youtubeEmbedUrl(live.youtube_url);
  const player = useGlobalPlayer();
  const source: PlayerSource = { key: `live:${liveId}`, kind: "live", platform: "youtube", url: live.youtube_url ?? "", title: live.title, subtitle: dj?.name ?? null, href: `/live/${liveId}` };

  // Moment de la vidéo où un disque a été lancé (heure de passage − heure de démarrage + décalage).
  function replayOffsetFor(tr: Track): number | null {
    if (!tr.played_at || !live.started_at) return null;
    const secs = (new Date(tr.played_at).getTime() - new Date(live.started_at).getTime()) / 1000 + (live.replay_offset ?? 0);
    return Number.isFinite(secs) ? Math.max(0, Math.round(secs) - 5) : null;
  }
  const cover = safeHttpsUrl(current?.cover_url);
  const price = formatPrice(current?.price, lang);
  const curLink = safeHttpsUrl(current?.discogs_url);

  /** Pastille si le disque est dans la collection ou la wantlist Discogs de l'utilisateur connecté. */
  function ownTag(tk: Track) {
    const id = owned && tk.discogs_url ? parseReleaseId(tk.discogs_url) : null;
    if (!id || !owned) return null;
    if (owned.collection.has(id)) return <span className="own-tag">{t("Dans ta collection", "In your collection")}</span>;
    if (owned.wantlist.has(id)) return <span className="own-tag own-want">{t("Dans ta wantlist", "In your wantlist")}</span>;
    return null;
  }

  /** Cœur « wantlist » d'un disque : il garde le live d'origine pour que le DJ voie l'impact de son passage. */
  function wish(tk: Track) {
    if (tk.sale_mode === "unreleased") return null;
    return (
      <FavoriteButton
        variant="icon"
        item={{ kind: "record", ref: safeHttpsUrl(tk.discogs_url) ?? `${tk.artist} — ${tk.title}`, title: `${tk.artist} — ${tk.title}`.slice(0, 200), subtitle: live.title, url: safeHttpsUrl(tk.discogs_url), price: tk.price, djId: dj?.id ?? null, sourceKind: "live", sourceId: liveId }}
      />
    );
  }

  // Étiquette unique : caddie rouge si à vendre, « Vendu » jaune si vendu, même taille partout.
  function saleTag(tk: Track, link: string | null, big = false) {
    if (tk.sale_mode === "unreleased") return <span className="unrel-tag">Unreleased</span>;
    if (tk.sold) return <span className="sold-tag">{t("Vendu", "Sold")}</span>;
    if (tk.sale_mode === "store")
      return dj ? (
        <Link className="store-tag" href={`/dj/${dj.slug}`}>{t("En magasin", "In store")}</Link>
      ) : (
        <span className="store-tag">{t("En magasin", "In store")}</span>
      );
    if (link)
      return (
        <a className={`buy-tag${big ? " buy-big" : ""}`} href={link} target="_blank" rel="noopener noreferrer" aria-label={t("Acheter ce disque", "Buy this record")} title={t("Acheter ce disque", "Buy this record")} onClick={() => { if (consent === "yes") trackImpact("live", liveId, "buy_click", `${tk.artist} — ${tk.title}`); }}>
          <CartIcon />{big && <span>{t("Acheter", "Buy")}</span>}
        </a>
      );
    return null;
  }

  return (
    <>
      <BackButton fallback="/explorer" />
      <header className="live-head">
        {live.status === "en_cours" && (
          <div className="live-badge">
            <span className="dot" />
            {t("En direct", "Live")}
          </div>
        )}
        {live.status === "a_venir" && (
          <span className="status-pill">{t("À venir", "Coming up")} · {formatDate(live.scheduled_at, lang)}</span>
        )}
        {live.status === "termine" && <span className="status-pill">Replay</span>}
        <h1 className="display live-title">{live.title}</h1>
        {dj && (
          <p className="live-dj">
            {t("avec", "with")}{" "}
            <Link href={`/dj/${dj.slug}`}>
              <strong>{dj.name}</strong>
            </Link>
            {dj.genre ? ` · ${dj.genre}` : ""}
            {dj.city ? ` · ${dj.city}` : ""}
          </p>
        )}
        <div className="live-follow">
          {dj && live.status !== "termine" && <FollowButton djId={dj.id} djName={dj.name} className="pill-btn" />}
          <FavoriteButton item={{ kind: "live", ref: live.id, title: live.title, subtitle: dj?.name ?? null, url: `/live/${live.id}`, djId: dj?.id ?? null }} />
        </div>
      </header>

      <div className="live-layout">
        <div className="player" ref={playerRef}>
          {embed ? (
            <PlayerSlot source={source} />
          ) : (
            <div className="player-empty">{t("La vidéo sera disponible au démarrage du live.", "The video will be available when the live starts.")}</div>
          )}
        </div>

        <aside className="now-panel">
          <div className="now-inner">
            {current ? (
              <>
                <p className="panel-label">
                  {t("En cours", "Now playing")} · {t("disque", "record")} {currentRank}/{tracks.length}
                </p>
                <div className="now-body">
                  {cover ? (
                    <img className="now-cover" src={cover} alt={`${t("Pochette de", "Cover of")} ${current.title}`} />
                  ) : (
                    <div className="vinyl-disc" aria-hidden />
                  )}
                  <div>
                    <h2 className="now-title">{current.title}</h2>
                    <p className="now-artist">{current.artist}</p>
                    {ownTag(current) && <p style={{ margin: "6px 0 0" }}>{ownTag(current)}</p>}
                    <div className="sale-line">
                      {price && current.sale_mode !== "unreleased" && <span className="now-price">{price}</span>}
                      {saleTag(current, curLink, true)}
                      {wish(current)}
                    </div>
                  </div>
                </div>
                {current.sale_mode === "unreleased" && (
                  <p className="muted" style={{ marginTop: 14 }}>{t("Disque inédit : pas encore à vendre. Reste à l'écoute !", "Unreleased record: not for sale yet. Stay tuned!")}</p>
                )}
                {current.sale_mode === "store" && !current.sold && (
                  <p className="muted" style={{ marginTop: 14 }}>
                    {t("Disponible uniquement en magasin", "Available in store only")}
                    {dj?.address ? <> · <PinIcon /> {dj.address}{dj.city && !dj.address.includes(dj.city) ? `, ${dj.city}` : ""}</> : dj?.city ? <> · <PinIcon /> {dj.city}</> : null}
                  </p>
                )}
              </>
            ) : !isReplay ? (
              <>
                <p className="panel-label">{t("Vinyle en cours", "Now playing")}</p>
                <p className="muted">
                  {live.status === "a_venir" && t("Le live n'a pas encore commencé.", "The live has not started yet.")}
                  {live.status === "en_cours" && t("Le premier disque arrive dans un instant…", "The first record is coming up in a moment…")}
                  </p>
              </>
            ) : null}
            {played.length > 0 && (
              <section className="track-section">
                <p className="panel-label">
                  {isReplay ? t("Tracklist du replay", "Replay tracklist") : t("Déjà passés", "Already played")} · {played.length}
                </p>
                <div className="track-scroll" ref={listRef} onScroll={measureList}>
                  {played.map((tk) => {
                    const link = safeHttpsUrl(tk.discogs_url);
                    const p = formatPrice(tk.price, lang);
                    const offset = isReplay && embed ? replayOffsetFor(tk) : null;
                    return (
                      <div key={tk.id} className={`track-row${tk.id === current?.id ? " is-current" : ""}${tk.sold ? " is-sold" : ""}`}>
                        <span className="track-pos">{tk.position}</span>
                        <div>
                          <div>{tk.title}</div>
                          <div className="track-artist">
                            {tk.artist}
                            {ownTag(tk) && <> {ownTag(tk)}</>}
                            {offset != null && (
                              <button className="replay-btn" onClick={() => { player?.play(source, offset); playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
                                ▶ {t("Écouter", "Listen")}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="track-right">
                          {!tk.sold && tk.sale_mode !== "unreleased" && p && <span className="track-price">{p}</span>}
                          {wish(tk)}
                          {saleTag(tk, link)}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {moreBelow && (
                  <button type="button" className="track-down" aria-label={t("Voir les disques suivants", "Show more records")} onClick={() => listRef.current?.scrollBy({ top: (listRef.current?.clientHeight ?? 200) * 0.8, behavior: "smooth" })}>
                    ↓
                  </button>
                )}
              </section>
            )}
          </div>
        </aside>
      </div>

    </>
  );
}
