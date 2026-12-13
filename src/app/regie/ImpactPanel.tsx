"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";

type Item = { kind: "live" | "mix"; id: string; title: string; slug: string; views: number; buy_clicks: number; favorites: number; wishes: number };
type Row = { kind: "live" | "mix"; id: string; track: string; n: number };
type Impact = { items: Item[]; clicks: Row[]; wishes: Row[] };

/** Impact des lives et des mixes du DJ : vues, clics « acheter », favoris, disques mis en wantlist. Compteurs anonymes. */
export default function ImpactPanel() {
  const t = useT();
  const [data, setData] = useState<Impact | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    let cancelled = false;
    sb.rpc("dj_impact").then(({ data: d, error: err }) => {
      if (cancelled) return;
      if (err) return setError(true);
      setData(d as Impact);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <p className="error">{t("Impossible de charger les statistiques pour le moment.", "Could not load the statistics right now.")}</p>;
  if (!data) return <p className="muted">{t("Chargement…", "Loading…")}</p>;

  const num = (v: number | string) => Number(v) || 0;
  const total = data.items.reduce(
    (a, x) => ({ views: a.views + num(x.views), clicks: a.clicks + num(x.buy_clicks), favs: a.favs + num(x.favorites), wishes: a.wishes + num(x.wishes) }),
    { views: 0, clicks: 0, favs: 0, wishes: 0 },
  );
  const perTrack = (it: Item) => {
    const map = new Map<string, { track: string; clicks: number; wishes: number }>();
    for (const r of data.clicks) if (r.kind === it.kind && r.id === it.id) map.set(r.track, { track: r.track, clicks: num(r.n), wishes: 0 });
    for (const r of data.wishes) {
      if (r.kind !== it.kind || r.id !== it.id) continue;
      const cur = map.get(r.track) ?? { track: r.track, clicks: 0, wishes: 0 };
      cur.wishes = num(r.n);
      map.set(r.track, cur);
    }
    return [...map.values()].sort((a, b) => b.clicks + b.wishes - (a.clicks + a.wishes));
  };

  return (
    <>
      <h2 className="display">{t("Impact de mes lives et mixes", "Impact of my lives and mixes")}</h2>
      <div className="stat-grid">
        {([[t("Vues", "Views"), total.views], [t("Clics « acheter »", "“Buy” clicks"), total.clicks], [t("Favoris", "Favourites"), total.favs], [t("Disques en wantlist", "Records in wantlists"), total.wishes]] as [string, number][]).map(([label, v]) => (
          <div key={label} className="stat"><span className="stat-n">{v}</span><span className="stat-l">{label}</span></div>
        ))}
      </div>
      <p className="hint" style={{ margin: "10px 0 18px" }}>
        {t("Compteurs anonymes : tu ne vois jamais qui a cliqué. Les vues et les clics ne sont comptés que pour les visiteurs qui ont accepté les lecteurs externes ; les favoris et les wantlists, eux, sont tous comptés.", "Anonymous counters: you never see who clicked. Views and clicks only count visitors who accepted external players; favourites and wantlists are all counted.")}
      </p>
      {data.items.length === 0 ? (
        <p className="muted">{t("Publie un live ou un mix pour voir son impact ici.", "Publish a live or a mix to see its impact here.")}</p>
      ) : (
        <div className="impact-wrap">
          <table className="impact-table">
            <thead>
              <tr>
                <th>{t("Live ou mix", "Live or mix")}</th>
                <th>{t("Vues", "Views")}</th>
                <th>{t("Clics achat", "Buy clicks")}</th>
                <th>{t("Favoris", "Favourites")}</th>
                <th>{t("Wantlist", "Wantlist")}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((it) => {
                const k = `${it.kind}-${it.id}`;
                const rows = perTrack(it);
                return (
                  <Fragment key={k}>
                    <tr>
                      <td>
                        <button className="link" style={{ background: "none", border: 0, padding: 0, cursor: rows.length ? "pointer" : "default", textAlign: "left", color: "inherit" }} onClick={() => rows.length && setOpen(open === k ? null : k)} aria-expanded={open === k}>
                          {rows.length > 0 ? (open === k ? "▾ " : "▸ ") : ""}{it.title} <span className="muted">· {it.kind === "live" ? "live" : "mix"}</span>
                        </button>{" "}
                        <Link href={it.kind === "live" ? `/live/${it.id}` : `/mix/${it.slug}`} className="hint">↗</Link>
                      </td>
                      <td>{num(it.views)}</td><td>{num(it.buy_clicks)}</td><td>{num(it.favorites)}</td><td>{num(it.wishes)}</td>
                    </tr>
                    {open === k && rows.map((r) => (
                      <tr key={`${k}-${r.track}`} className="impact-sub"><td>{r.track}</td><td></td><td>{r.clicks}</td><td></td><td>{r.wishes}</td></tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
