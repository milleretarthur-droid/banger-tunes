"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { safeHttpsUrl } from "@/lib/urls";
import { formatPrice } from "@/lib/format";
import { useSession } from "@/lib/useSession";
import { useLang, useT } from "@/lib/i18n";

type Fav = {
  kind: "live" | "mix" | "record";
  ref: string;
  title: string;
  subtitle: string | null;
  url: string | null;
  price: number | null;
  bought: boolean;
  created_at: string;
};

/** Espace de l'auditeur : lives et mixes favoris, wantlist de disques à acheter. */
export default function FavorisPage() {
  const t = useT();
  const lang = useLang();
  const { session, ready } = useSession();
  const userId = session?.user.id ?? null;
  const [items, setItems] = useState<Fav[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hideBought, setHideBought] = useState(false);

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !userId) return;
    const { data, error: err } = await sb.from("favorites").select("kind,ref,title,subtitle,url,price,bought,created_at").order("created_at", { ascending: false }).limit(1000);
    if (err) return setError(t("Impossible de charger tes favoris pour le moment.", "Could not load your favourites right now."));
    setItems((data as Fav[] | null) ?? []);
  }, [userId, t]);
  useEffect(() => {
    void load();
  }, [load]);

  async function remove(f: Fav) {
    const sb = getSupabase();
    if (!sb) return;
    setItems((l) => l && l.filter((x) => !(x.kind === f.kind && x.ref === f.ref)));
    const { error: err } = await sb.from("favorites").delete().eq("kind", f.kind).eq("ref", f.ref);
    if (err) void load();
  }
  async function setBought(f: Fav, bought: boolean) {
    const sb = getSupabase();
    if (!sb) return;
    setItems((l) => l && l.map((x) => (x.kind === f.kind && x.ref === f.ref ? { ...x, bought } : x)));
    const { error: err } = await sb.from("favorites").update({ bought }).eq("kind", f.kind).eq("ref", f.ref);
    if (err) void load();
  }
  async function addRecord(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const sb = getSupabase();
    if (!sb) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    const title = String(fd.get("title") ?? "").trim().slice(0, 200);
    const linkRaw = String(fd.get("url") ?? "").trim();
    const url = linkRaw ? safeHttpsUrl(linkRaw) : null;
    if (!title) return;
    if (linkRaw && !url) return setError(t("Le lien doit être une adresse web en https://…", "The link must be a web address starting with https://…"));
    const priceRaw = String(fd.get("price") ?? "").trim();
    const { error: err } = await sb.from("favorites").insert({ kind: "record", ref: url ?? title, title, url, price: priceRaw ? Number(priceRaw) : null });
    if (err) return setError(err.code === "23505" ? t("Ce disque est déjà dans ta wantlist.", "This record is already in your wantlist.") : t("Ajout impossible pour le moment.", "Could not add it right now."));
    form.reset();
    void load();
  }

  if (!ready) return <div className="fav-page muted">{t("Chargement…", "Loading…")}</div>;
  if (!session) {
    return (
      <div className="fav-page">
        <h1 className="display">{t("Mes favoris", "My favourites")}</h1>
        <p className="muted" style={{ margin: "10px 0 20px" }}>
          {t("Crée un compte gratuit pour garder tes lives et mixes préférés, et te faire une wantlist de disques à acheter.", "Create a free account to keep your favourite lives and mixes, and build a wantlist of records to buy.")}
        </p>
        <div className="control-meta">
          <Link href="/connexion?mode=inscription&next=/favoris" className="btn">{t("Créer un compte", "Create an account")}</Link>
          <Link href="/connexion?next=/favoris" className="btn-ghost">{t("Se connecter", "Log in")}</Link>
        </div>
      </div>
    );
  }

  const lives = (items ?? []).filter((x) => x.kind === "live");
  const mixes = (items ?? []).filter((x) => x.kind === "mix");
  const records = (items ?? []).filter((x) => x.kind === "record" && !(hideBought && x.bought));
  const pageList = (list: Fav[], empty: string) =>
    list.length === 0 ? (
      <p className="muted">{empty}</p>
    ) : (
      list.map((f) => (
        <div key={f.ref} className="fav-row">
          <div>
            <div className="fav-title">{f.title}</div>
            {f.subtitle && <div className="fav-sub">{f.subtitle}</div>}
          </div>
          <div className="fav-actions">
            {f.url && <Link className="chip" href={f.url}>{t("Ouvrir", "Open")}</Link>}
            <button className="btn-ghost" onClick={() => void remove(f)}>{t("Retirer", "Remove")}</button>
          </div>
        </div>
      ))
    );

  return (
    <div className="fav-page">
      <h1 className="display">{t("Mes favoris", "My favourites")}</h1>
      <p className="muted">{session.user.email}</p>
      {error && <p className="error">{error}</p>}

      <h2 className="display">{t("Ma wantlist", "My wantlist")} {items ? `(${items.filter((x) => x.kind === "record").length})` : ""}</h2>
      <p className="hint">{t("Les disques que tu veux acheter, ajoutés depuis un live, un mix ou à la main. Les prix et la disponibilité se vérifient sur l'annonce Discogs.", "Records you want to buy, added from a live, a mix or by hand. Prices and availability are shown on the Discogs listing.")}</p>
      <label className="hint" style={{ display: "flex", gap: 8, margin: "8px 0" }}>
        <input type="checkbox" checked={hideBought} onChange={(e) => setHideBought(e.target.checked)} /> {t("Masquer les disques déjà achetés", "Hide records already bought")}
      </label>
      {items === null ? (
        <p className="muted">{t("Chargement…", "Loading…")}</p>
      ) : records.length === 0 ? (
        <p className="muted">{t("Rien ici pour l'instant. Touche le ♡ à côté d'un disque pendant un live ou un mix.", "Nothing here yet. Tap the ♡ next to a record during a live or a mix.")}</p>
      ) : (
        records.map((f) => {
          const link = safeHttpsUrl(f.url);
          return (
            <div key={f.ref} className={`fav-row${f.bought ? " is-bought" : ""}`}>
              <div>
                <div className="fav-title">{f.title}</div>
                <div className="fav-sub">
                  {f.subtitle ? `${t("Entendu dans", "Heard in")} ${f.subtitle}` : t("Ajouté à la main", "Added by hand")}
                  {f.price != null ? ` · ${formatPrice(f.price, lang)}` : ""}
                </div>
              </div>
              <div className="fav-actions">
                {link && <a className="chip" href={link} target="_blank" rel="noopener noreferrer">{t("Voir l'annonce", "See the listing")} ↗</a>}
                <button className={`chip${f.bought ? " is-selected" : ""}`} onClick={() => void setBought(f, !f.bought)} aria-pressed={f.bought}>
                  {f.bought ? t("Acheté", "Bought") : t("Marquer acheté", "Mark as bought")}
                </button>
                <button className="btn-ghost" onClick={() => void remove(f)}>{t("Retirer", "Remove")}</button>
              </div>
            </div>
          );
        })
      )}

      <details style={{ marginTop: 16 }}>
        <summary className="link">{t("Ajouter un disque à la main", "Add a record by hand")}</summary>
        <form className="fav-add" onSubmit={addRecord}>
          <div className="field"><label htmlFor="fv-title">{t("Artiste — titre", "Artist — title")}</label><input id="fv-title" name="title" required maxLength={200} /></div>
          <div className="field"><label htmlFor="fv-url">{t("Lien (facultatif)", "Link (optional)")}</label><input id="fv-url" name="url" type="url" placeholder="https://www.discogs.com/…" /></div>
          <div className="field"><label htmlFor="fv-price">{t("Prix visé en € (facultatif)", "Target price in € (optional)")}</label><input id="fv-price" name="price" type="number" min="0" step="0.01" /></div>
          <button className="btn" type="submit">{t("Ajouter", "Add")}</button>
        </form>
      </details>

      <h2 className="display">{t("Lives favoris", "Favourite lives")}</h2>
      {items === null ? null : pageList(lives, t("Aucun live en favori. Touche « ♡ Favori » sur la page d'un live.", "No favourite live yet. Tap “♡ Favourite” on a live page."))}

      <h2 className="display">{t("Mixes favoris", "Favourite mixes")}</h2>
      {items === null ? null : pageList(mixes, t("Aucun mix en favori. Touche « ♡ Favori » sur la page d'un mix.", "No favourite mix yet. Tap “♡ Favourite” on a mix page."))}

      <div className="control-meta" style={{ marginTop: 34 }}>
        <button className="btn-ghost" onClick={() => void getSupabase()?.auth.signOut()}>{t("Se déconnecter", "Log out")}</button>
      </div>
    </div>
  );
}
