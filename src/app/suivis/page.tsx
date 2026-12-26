"use client";

import { ChevronRightIcon, TrashIcon } from "@/components/Icons";
import FavPlaylist from "@/components/FavPlaylist";
import FavTabs from "@/components/FavTabs";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";
import FavoriteButton from "@/components/FavoriteButton";
import type { BacItem } from "@/lib/discogs";

type Follow = { seller: string; last_seen_at: string };
type State = { news: BacItem[]; full: boolean } | "loading" | "error";

/** Mes vendeurs : les vendeurs Discogs suivis et leurs nouveautés depuis la dernière visite de leur bac. */
export default function SuivisPage() {
  const t = useT();
  const { session, ready } = useSession();
  const userId = session?.user.id ?? null;
  const [follows, setFollows] = useState<Follow[] | null>(null);
  const [state, setState] = useState<Record<string, State>>({});
  const [open, setOpen] = useState<string | null>(null);

  const check = useCallback(async (f: Follow) => {
    setState((s) => ({ ...s, [f.seller]: "loading" }));
    try {
      const res = await fetch(`/api/discogs/inventory?username=${encodeURIComponent(f.seller)}&page=1`);
      if (!res.ok) throw new Error("x");
      const data = (await res.json()) as { items: BacItem[] };
      const since = Date.parse(f.last_seen_at);
      const news = data.items.filter((it) => it.posted && Date.parse(it.posted) > since);
      setState((s) => ({ ...s, [f.seller]: { news, full: news.length >= data.items.length && data.items.length > 0 } }));
    } catch {
      setState((s) => ({ ...s, [f.seller]: "error" }));
    }
  }, []);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !userId) return;
    void sb.from("seller_follows").select("seller,last_seen_at").order("created_at", { ascending: false }).limit(30).then(({ data }) => {
      const list = (data as Follow[] | null) ?? [];
      setFollows(list);
      // Un vendeur à la fois : l'API Discogs est limitée en débit.
      void (async () => {
        for (const f of list) await check(f);
      })();
    });
  }, [userId, check]);

  async function unfollow(seller: string) {
    setFollows((l) => l && l.filter((f) => f.seller !== seller));
    await getSupabase()?.from("seller_follows").delete().eq("seller", seller);
  }

  if (!ready) return <div className="fav-page muted">{t("Chargement…", "Loading…")}</div>;
  if (!session) {
    return (
      <div className="fav-page">
        <h1 className="display">{t("Favoris", "Favourites")}</h1>
        <p className="muted" style={{ margin: "10px 0 20px" }}>{t("Crée un compte gratuit pour suivre des vendeurs Discogs et voir leurs nouveautés.", "Create a free account to follow Discogs sellers and see what's new in their crate.")}</p>
        <div className="control-meta">
          <Link href="/connexion?mode=inscription&next=/suivis" className="btn">{t("Créer un compte", "Create an account")}</Link>
          <Link href="/connexion?next=/suivis" className="btn-ghost">{t("Se connecter", "Log in")}</Link>
        </div>
      </div>
    );
  }
  return (
    <div className="fav-page">
      <h1 className="display">{t("Favoris", "Favourites")}</h1>
      <FavTabs active="vendeurs" counts={{ vendeurs: follows?.length }} />
      {follows && follows.length > 0 && (
        <Link className="btn fav-listen" href={`/radio?bacs=${follows.slice(0, 8).map((f) => encodeURIComponent(f.seller)).join(",")}`}>{t("Écouter la radio de mes vendeurs", "Listen to my sellers' radio")}</Link>
      )}
      <p className="hint">{t("Les nouveautés sont les disques mis en vente depuis ta dernière visite de leur bac. Pour suivre un vendeur, ouvre son bac dans le Digger et touche « Suivre ».", "New records are those listed since you last visited their crate. To follow a seller, open their crate in the Digger and tap “Follow”.")}</p>
      {follows === null ? (
        <p className="muted">{t("Chargement…", "Loading…")}</p>
      ) : follows.length === 0 ? (
        <p className="muted">{t("Tu ne suis aucun vendeur pour l'instant.", "You are not following any seller yet.")} <Link className="link" href="/digger">{t("Ouvrir le Digger", "Open the Digger")}</Link></p>
      ) : (
        follows.map((f) => {
          const s = state[f.seller];
          const n = s && typeof s === "object" ? s.news.length : 0;
          return (
            <div key={f.seller}>
              <div className="pl-row">
                <div>
                  <Link className="t" href={`/digger/${encodeURIComponent(f.seller)}`}>{f.seller}</Link>
                  <div className="fav-sub">
                    {s === "loading" || !s ? t("Vérification…", "Checking…") : s === "error" ? t("Discogs ne répond pas pour le moment", "Discogs is not responding right now") : n > 0 ? `${s.full ? `${n}+` : n} ${t("nouveaux disques", "new records")}` : t("à jour", "up to date")}
                  </div>
                </div>
                <div className="fav-actions">
                  {n > 0 && <button className={`pl-icon chev${open === f.seller ? " is-open" : ""}`} aria-expanded={open === f.seller} onClick={() => setOpen(open === f.seller ? null : f.seller)} aria-label={open === f.seller ? t("Masquer les nouveautés", "Hide new records") : t("Voir les nouveautés", "See new records")} title={open === f.seller ? t("Masquer les nouveautés", "Hide new records") : t("Voir les nouveautés", "See new records")}><ChevronRightIcon /></button>}
                  <Link className="chip" href={`/digger/${encodeURIComponent(f.seller)}`}>{t("Voir le bac", "See the crate")}</Link>
                  <button className="pl-icon" onClick={() => void unfollow(f.seller)} aria-label={`${t("Ne plus suivre", "Unfollow")} ${f.seller}`} title={t("Ne plus suivre", "Unfollow")}><TrashIcon /></button>
                </div>
              </div>
              {open === f.seller && s && typeof s === "object" && (
                <div className="fav-seller-new">
                  <FavPlaylist
                    playLabel={t("Écouter les nouveautés", "Play the new records")}
                    records={s.news.slice(0, 30).map((it) => ({ ref: it.url, title: `${it.artist} — ${it.title}`, subtitle: it.condition ?? null, url: it.url, price: it.price, bought: false, release_id: it.releaseId ?? null, video_id: null, source_kind: null, source_id: null }))}
                    extra={(r) => <FavoriteButton variant="icon" item={{ kind: "record", ref: r.ref, title: r.title, subtitle: `Digger · ${f.seller}`, url: r.url, price: r.price, releaseId: r.release_id, seller: f.seller }} />}
                  />
                  <p className="hint">Data provided by Discogs.</p>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
