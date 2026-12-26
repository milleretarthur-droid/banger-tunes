"use client";

import FavTabs, { type FavTab } from "@/components/FavTabs";
import DiscogsLink from "@/components/DiscogsLink";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { getSupabase } from "@/lib/supabase";
import { safeHttpsUrl } from "@/lib/urls";
import { formatPrice } from "@/lib/format";
import { useSession } from "@/lib/useSession";
import { useLang, useT } from "@/lib/i18n";
import FavPlaylist from "@/components/FavPlaylist";
import { ArrowRightIcon, TrashIcon } from "@/components/Icons";

type Fav = {
  kind: "live" | "mix" | "record";
  ref: string;
  title: string;
  subtitle: string | null;
  url: string | null;
  price: number | null;
  bought: boolean;
  created_at: string;
  seller: string | null;
  release_id: number | null;
  video_id: string | null;
  source_kind: "live" | "mix" | null;
  source_id: string | null;
};

/** Espace de l'auditeur : lives et mixes favoris, wantlist de disques à acheter. */
export default function FavorisPage() {
  return (
    <Suspense fallback={null}>
      <FavorisInner />
    </Suspense>
  );
}

function FavorisInner() {
  const tabParam = useSearchParams().get("onglet");
  const tab: FavTab = tabParam === "playlists" ? "playlists" : tabParam === "lives" ? "lives" : "disques";
  const t = useT();
  const lang = useLang();
  const { session, ready } = useSession();
  const userId = session?.user.id ?? null;
  const [items, setItems] = useState<Fav[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [show, setShow] = useState<"todo" | "bought">("todo");
  const [lists, setLists] = useState<{ id: string; name: string; is_public: boolean; playlist_items: { count: number }[] }[] | null>(null);
  const [newName, setNewName] = useState("");
  const [mixSlugs, setMixSlugs] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !userId) return;
    const { data, error: err } = await sb.from("favorites").select("kind,ref,title,subtitle,url,price,bought,created_at,release_id,video_id,source_kind,source_id,seller").order("created_at", { ascending: false }).limit(1000);
    if (err) return setError(t("Impossible de charger tes favoris pour le moment.", "Could not load your favourites right now."));
    setItems((data as Fav[] | null) ?? []);
  }, [userId, t]);
  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const ids = Array.from(new Set((items ?? []).filter((x) => x.kind === "record" && x.source_kind === "mix" && x.source_id).map((x) => x.source_id as string)));
    const sb = getSupabase();
    if (!sb || ids.length === 0) return;
    void sb.from("mixes").select("id,slug").in("id", ids).then(({ data }) => {
      setMixSlugs(Object.fromEntries(((data ?? []) as { id: string; slug: string }[]).map((m) => [m.id, m.slug])));
    });
  }, [items]);

  const loadLists = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !userId) return;
    const { data } = await sb.from("playlists").select("id,name,is_public,playlist_items(count)").order("created_at", { ascending: false }).limit(50);
    setLists((data as typeof lists) ?? []);
  }, [userId]);
  useEffect(() => {
    void loadLists();
  }, [loadLists]);
  async function createList(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const n = newName.trim();
    if (!n) return;
    const { error: err } = await getSupabase()!.from("playlists").insert({ name: n.slice(0, 80) });
    if (err) return setError(err.message.includes("Limite") ? err.message : t("Création impossible pour le moment.", "Could not create it right now."));
    setNewName("");
    void loadLists();
  }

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

  const allRecords = (items ?? []).filter((x) => x.kind === "record");
  const lives = (items ?? []).filter((x) => x.kind === "live");
  const mixes = (items ?? []).filter((x) => x.kind === "mix");
  const records = (items ?? []).filter((x) => x.kind === "record" && (show === "bought" ? x.bought : !x.bought));
  const sellerOf = (f: Fav) => f.seller ?? (f.subtitle?.startsWith("Digger · ") ? f.subtitle.slice(9).trim() : null);
  const sellerMap = new Map<string, { seller: string; count: number; total: number }>();
  for (const f of (items ?? []).filter((x) => x.kind === "record" && !x.bought)) {
    const s = sellerOf(f);
    if (!s) continue;
    const g = sellerMap.get(s) ?? { seller: s, count: 0, total: 0 };
    g.count += 1;
    g.total += f.price ?? 0;
    sellerMap.set(s, g);
  }
  const sellerGroups = Array.from(sellerMap.values()).filter((g) => g.count >= 2).sort((a, b) => b.count - a.count);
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
            {f.kind === "record" && <DiscogsLink releaseId={f.release_id} url={f.url} className="dg-sm" />}
            {f.url && <Link className="pl-icon" href={f.url} aria-label={`${t("Ouvrir", "Open")} ${f.title}`} title={t("Ouvrir", "Open")}><ArrowRightIcon /></Link>}
            <button className="pl-icon" onClick={() => void remove(f)} aria-label={`${t("Retirer", "Remove")} ${f.title}`} title={t("Retirer", "Remove")}><TrashIcon /></button>
          </div>
        </div>
      ))
    );

  return (
    <div className="fav-page">
      <h1 className="display">{t("Favoris", "Favourites")}</h1>
      <FavTabs active={tab} counts={{ disques: allRecords.length, playlists: lists?.length, lives: lives.length + mixes.length }} />
      {error && <p className="error">{error}</p>}

      {tab === "disques" && (
        <>
      <p className="hint">{t("Les disques que tu veux acheter, ajoutés depuis le Digger, un live, un mix ou à la main : écoute-les ici et achète-les d\'un clic. Les prix et la disponibilité se vérifient sur l'annonce Discogs.", "Records you want to buy, added from the Digger, a live, a mix or by hand: listen to them here and buy them in one click. Prices and availability are shown on the Discogs listing.")}</p>
      {sellerGroups.length > 0 && (
        <div className="fav-groups">
          <h3>{t("Regrouper tes envois", "Combine your shipping")}</h3>
          <p className="hint">{t("Plusieurs disques chez le même vendeur : commande-les ensemble sur Discogs pour ne payer qu'un seul envoi.", "Several records from the same seller: order them together on Discogs to pay shipping only once.")}</p>
          {sellerGroups.map((g) => (
            <div key={g.seller} className="fav-group">
              <div>
                <strong>{g.seller}</strong>
                <span className="fav-sub"> · {g.count} {t("disques", "records")}{g.total ? ` · ${formatPrice(g.total, lang)}` : ""}</span>
              </div>
              <Link className="chip" href={`/digger/${encodeURIComponent(g.seller)}`}>{t("Voir son bac", "See the crate")}</Link>
            </div>
          ))}
        </div>
      )}
      <div className="fav-sub-filter" role="group" aria-label={t("Filtrer les disques", "Filter records")}>
        <button type="button" className={`chip${show === "todo" ? " is-selected" : ""}`} aria-pressed={show === "todo"} onClick={() => setShow("todo")}>{t("À acheter", "To buy")} {allRecords.filter((x) => !x.bought).length}</button>
        <button type="button" className={`chip${show === "bought" ? " is-selected" : ""}`} aria-pressed={show === "bought"} onClick={() => setShow("bought")}>{t("Achetés", "Bought")} {allRecords.filter((x) => x.bought).length}</button>
      </div>
      {items === null ? (
        <p className="muted">{t("Chargement…", "Loading…")}</p>
      ) : records.length === 0 ? (
        <p className="muted">{t("Rien ici pour l'instant. Touche le ♡ à côté d'un disque dans le Digger, pendant un live ou un mix.", "Nothing here yet. Tap the ♡ next to a record in the Digger, during a live or a mix.")}</p>
      ) : (
        <FavPlaylist mixSlugs={mixSlugs} records={records} onBought={(r, bought) => void setBought(r as unknown as Fav, bought)} />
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

        </>
      )}

      {tab === "playlists" && (
        <>
      <p className="hint">{t("Range des disques dans des playlists depuis le Digger (« ＋ »), écoute-les et partage-les par lien.", "Keep records in playlists from the Digger (“＋”), listen to them and share them by link.")}</p>
      {lists && lists.map((l) => (
        <div key={l.id} className="pl-row">
          <div>
            <Link className="t" href={`/playlist/${l.id}`}>{l.name}</Link>
            <div className="fav-sub">{l.playlist_items?.[0]?.count ?? 0} {t("disques", "records")} · {l.is_public ? t("publique", "public") : t("privée", "private")}</div>
          </div>
          <Link className="pl-icon" href={`/playlist/${l.id}`} aria-label={`${t("Ouvrir", "Open")} ${l.name}`} title={t("Ouvrir", "Open")}><ArrowRightIcon /></Link>
        </div>
      ))}
      <form onSubmit={createList} style={{ display: "flex", gap: 6, margin: "10px 0" }}>
        <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} placeholder={t("Nouvelle playlist", "New playlist")} aria-label={t("Nom de la nouvelle playlist", "New playlist name")} />
        <button className="btn" type="submit" disabled={!newName.trim()}>{t("Créer", "Create")}</button>
      </form>

        </>
      )}

      {tab === "lives" && (
        <>
      <h2 className="fav-h2">{t("Lives favoris", "Favourite lives")}</h2>
      {items === null ? null : pageList(lives, t("Aucun live en favori. Touche « ♡ Favori » sur la page d'un live.", "No favourite live yet. Tap “♡ Favourite” on a live page."))}

      <h2 className="fav-h2">{t("Mixes favoris", "Favourite mixes")}</h2>
      {items === null ? null : pageList(mixes, t("Aucun mix en favori. Touche « ♡ Favori » sur la page d'un mix.", "No favourite mix yet. Tap “♡ Favourite” on a mix page."))}

        </>
      )}

      <div className="control-meta" style={{ marginTop: 34 }}>
        <button className="btn-ghost" onClick={() => void getSupabase()?.auth.signOut()}>{t("Se déconnecter", "Log out")}</button>
      </div>
    </div>
  );
}
