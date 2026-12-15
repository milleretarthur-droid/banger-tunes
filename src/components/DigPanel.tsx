"use client";

import CartIcon from "./CartIcon";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang, useT } from "@/lib/i18n";

type Dig = {
  mixes: { title: string; slug: string; style: string | null; dj: string }[];
  records: { title: string; artist: string; url: string; reason: "mix" | "style"; mix: { title: string; slug: string }; dj: string }[];
  djs: { name: string; slug: string; seller: string }[];
};

type About = { title: string; extract: string; url: string };
type Infos = { artist: About | null; album: About | null };

/** « Creuser à partir de ce disque » : rebonds vers des disques, des mixes et des bacs proches. */
export default function DigPanel({ listingId, artist, title, seller, onClose }: { listingId: number; artist: string; title: string; seller: string; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const [infos, setInfos] = useState<Infos | null>(null);
  const [data, setData] = useState<Dig | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    const qs = new URLSearchParams({ listing: String(listingId), artist, seller });
    fetch(`/api/dig?${qs}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Dig) => alive && setData(d))
      .catch(() => alive && setError(true));
    const about = new URLSearchParams({ artist, album: title, lang });
    fetch(`/api/about?${about}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Infos | null) => alive && setInfos(d))
      .catch(() => {});
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => {
      alive = false;
      window.removeEventListener("keydown", esc);
    };
  }, [listingId, artist, title, seller, lang, onClose]);

  const byMix = data?.records.filter((r) => r.reason === "mix") ?? [];
  const byStyle = data?.records.filter((r) => r.reason === "style") ?? [];
  const empty = data && data.records.length === 0 && data.mixes.length === 0 && data.djs.length === 0;

  const rows = (list: Dig["records"]) => (
    <ul className="dig-list">
      {list.map((r) => (
        <li key={r.url}>
          <span className="dig-main"><strong>{r.artist}</strong><em>{r.title}</em></span>
          <span className="dig-src">
            {t("dans", "in")} <Link href={`/mix/${r.mix.slug}`}>{r.mix.title}</Link>{r.dj ? ` · ${r.dj}` : ""}
          </span>
          <a className="chip" href={r.url} target="_blank" rel="noopener noreferrer"><CartIcon /> {t("Voir l'annonce", "See the listing")}</a>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="dig-overlay" onClick={onClose}>
      <aside className="dig-panel" role="dialog" aria-label={t("En savoir plus sur ce disque", "Learn more about this record")} onClick={(e) => e.stopPropagation()}>
        <header>
          <div>
            <p className="dig-kicker">{t("En savoir plus", "Learn more")}</p>
            <h3>{artist} — {title}</h3>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose} aria-label={t("Fermer", "Close")}>✕</button>
        </header>
        {infos && (infos.artist || infos.album) && (
          <section className="dig-about">
            {([[t("L'artiste", "The artist"), infos.artist], [t("L'album", "The album"), infos.album]] as const).map(([label, a]) =>
              a ? (
                <div key={label}>
                  <h4>{label} · {a.title}</h4>
                  <p>{a.extract}</p>
                  <a href={a.url} target="_blank" rel="noopener noreferrer">{t("Lire sur Wikipédia", "Read on Wikipedia")} ↗</a>
                </div>
              ) : null,
            )}
            <p className="muted dig-note">{t("Texte de Wikipédia, sous licence CC BY-SA.", "Text from Wikipedia, licensed CC BY-SA.")}</p>
          </section>
        )}
        {!data && !error && <p className="muted">{t("Recherche…", "Searching…")}</p>}
        {error && <p className="error">{t("Impossible de charger les suggestions pour le moment.", "Could not load suggestions right now.")}</p>}
        {empty && (
          <p className="muted">{t("Pas encore de suggestion pour ce disque : elles arrivent à mesure que les DJ publient des mixes avec leurs disques.", "No suggestions for this record yet: they grow as DJs publish mixes with their records.")}</p>
        )}
        {byMix.length > 0 && (
          <section>
            <h4>{t("Passés dans les mêmes mixes", "Played in the same mixes")}</h4>
            {rows(byMix)}
          </section>
        )}
        {byStyle.length > 0 && (
          <section>
            <h4>{t("Du même style", "Same style")}</h4>
            {rows(byStyle)}
          </section>
        )}
        {data && data.djs.length > 0 && (
          <section>
            <h4>{t("Creuser le bac d'un DJ", "Dig a DJ's crate")}</h4>
            <div className="dig-chips">
              {data.djs.map((d) => (
                <Link key={d.slug} className="chip" href={`/digger/${encodeURIComponent(d.seller)}`}>{d.name} →</Link>
              ))}
            </div>
          </section>
        )}
        <p className="muted dig-note">{t("Suggestions tirées des mixes publiés sur Banger Tunes. Disponibilité et prix : voir l'annonce Discogs.", "Suggestions taken from mixes published on Banger Tunes. Availability and price: see the Discogs listing.")}</p>
      </aside>
    </div>
  );
}
