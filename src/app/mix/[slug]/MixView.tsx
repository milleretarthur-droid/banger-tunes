"use client";

import { PinIcon } from "@/components/Icons";
import BackButton from "@/components/BackButton";
import { useEffect, useRef } from "react";
import Link from "next/link";
import CartIcon from "@/components/CartIcon";
import FollowButton from "@/components/FollowButton";
import FavoriteButton from "@/components/FavoriteButton";
import { trackImpact } from "@/lib/impact";
import { formatPrice } from "@/lib/format";
import { useConsent } from "@/lib/consent";
import { PlayerSlot, useGlobalPlayer, type PlayerSource } from "@/components/GlobalPlayer";
import { formatDuration, formatTimestamp, isAuto, mixEmbedUrl, mixTypeLabel, PLATFORM_LABEL } from "@/lib/mixes";
import { safeHttpsUrl } from "@/lib/urls";
import { useLang } from "@/lib/i18n";
import { makeT } from "@/lib/lang";
import type { Dj, Mix, MixTrack } from "@/lib/types";

export default function MixView({ mix, dj, tracks }: { mix: Mix; dj: Dj | null; tracks: MixTrack[] }) {
  const lang = useLang();
  const t = makeT(lang);
  const playerBox = useRef<HTMLDivElement>(null);
  const player = useGlobalPlayer();
  const { consent } = useConsent();

  // Impact pour le DJ : une vue par session de navigation, avec le consentement uniquement (aucun identifiant).
  useEffect(() => {
    if (consent !== "yes") return;
    try {
      const k = `bt_view_${mix.id}`;
      if (window.sessionStorage.getItem(k)) return;
      window.sessionStorage.setItem(k, "1");
    } catch {
      /* stockage indisponible : on compte quand même */
    }
    trackImpact("mix", mix.id, "view");
  }, [consent, mix.id]);

  const src = mixEmbedUrl(mix.platform, mix.url);
  const source: PlayerSource = { key: `mix:${mix.id}`, kind: "mix", platform: mix.platform, url: mix.url, title: mix.title, subtitle: dj?.name ?? null, href: `/mix/${mix.slug}` };

  function jump(seconds: number) {
    playerBox.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    player?.play(source, seconds);
  }

  /** Cœur « wantlist » d'un disque : il garde le mix d'origine pour que le DJ voie l'impact de son passage. */
  function wish(tk: MixTrack) {
    if (tk.sale_mode === "unreleased") return null;
    return (
      <FavoriteButton
        variant="icon"
        item={{ kind: "record", ref: safeHttpsUrl(tk.discogs_url) ?? `${tk.artist} — ${tk.title}`, title: `${tk.artist} — ${tk.title}`.slice(0, 200), subtitle: mix.title, url: safeHttpsUrl(tk.discogs_url), price: tk.price, djId: dj?.id ?? null, sourceKind: "mix", sourceId: mix.id }}
      />
    );
  }

  function saleTag(tk: MixTrack, link: string | null) {
    if (tk.sale_mode === "unreleased") return <span className="unrel-tag">Unreleased</span>;
    if (tk.sold) return <span className="sold-tag">{t("Vendu", "Sold")}</span>;
    if (tk.sale_mode === "store")
      return dj ? <Link className="store-tag" href={`/dj/${dj.slug}`}>{t("En magasin", "In store")}</Link> : <span className="store-tag">{t("En magasin", "In store")}</span>;
    if (link)
      return (
        <a className="buy-tag" href={link} target="_blank" rel="noopener noreferrer" aria-label={t("Acheter ce disque", "Buy this record")} title={t("Acheter ce disque", "Buy this record")} onClick={() => { if (consent === "yes") trackImpact("mix", mix.id, "buy_click", `${tk.artist} — ${tk.title}`); }}>
          <CartIcon />
        </a>
      );
    return null;
  }

  return (
    <>
      <BackButton fallback="/explorer" />
      <header className="live-head">
        <span className="status-pill">{mixTypeLabel(mix)} · {PLATFORM_LABEL[mix.platform]}</span>
        <h1 className="display live-title">{mix.title}</h1>
        {(mix.style || mix.duration_minutes) && (
          <p className="muted">{[mix.style, mix.duration_minutes ? formatDuration(mix.duration_minutes) : null].filter(Boolean).join(" · ")}</p>
        )}
        {isAuto(mix) && (
          <p className="hint">{t("Auto mix : mix automatique composé à partir d'une sélection de disques, pas enregistré en direct par un DJ.", "Auto mix: an automatic mix built from a selection of records, not recorded live by a DJ.")}</p>
        )}
        {dj && (
          <p className="live-dj">
            {t("par", "by")} <Link href={`/dj/${dj.slug}`}><strong>{dj.name}</strong></Link>
            {dj.genre ? ` · ${dj.genre}` : ""}
            {dj.city ? ` · ${dj.city}` : ""}
          </p>
        )}
        <div className="live-follow">
          {dj && <FollowButton djId={dj.id} djName={dj.name} className="pill-btn" />}
          <FavoriteButton item={{ kind: "mix", ref: mix.id, title: mix.title, subtitle: dj?.name ?? null, url: `/mix/${mix.slug}`, djId: dj?.id ?? null }} />
        </div>
      </header>

      <div className="mix-layout">
        <div ref={playerBox} className={`mix-player mix-${mix.platform}`}>
          {src ? (
            <PlayerSlot source={source} />
          ) : (
            <div className="player-empty">{t("Le lien de ce mix n'est plus valide.", "This mix's link is no longer valid.")}</div>
          )}
        </div>
      </div>

      <section className="history">
        <h2 className="display">{t("Les disques du mix", "Records in the mix")}</h2>
        {tracks.length === 0 ? (
          <p className="muted">{t("Le créateur n'a pas encore ajouté la liste des disques.", "The creator has not added the list of records yet.")}</p>
        ) : (
          tracks.map((tk) => {
            const link = safeHttpsUrl(tk.discogs_url);
            const p = formatPrice(tk.price, lang);
            return (
              <div key={tk.id} className={`track-row${tk.sold ? " is-sold" : ""}`}>
                <span className="track-pos">{tk.position}</span>
                <div>
                  <div>{tk.title}</div>
                  <div className="track-artist">
                    {tk.artist}
                    {tk.start_seconds != null && (
                      <button className="replay-btn" onClick={() => jump(tk.start_seconds as number)}>
                        ▶ {formatTimestamp(tk.start_seconds)}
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
          })
        )}
        {dj?.address && tracks.some((x) => x.sale_mode === "store" && !x.sold) && (
          <p className="muted" style={{ marginTop: 16 }}><PinIcon /> {t("Disques « en magasin » :", "“In store” records:")} {dj.address}{dj.city && !dj.address.includes(dj.city) ? `, ${dj.city}` : ""}</p>
        )}
      </section>
    </>
  );
}
