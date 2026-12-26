"use client";

import BackButton from "@/components/BackButton";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";
import { BackIcon, PencilIcon, TrashIcon } from "@/components/Icons";
import FavPlaylist, { type PlaylistRecord } from "@/components/FavPlaylist";

type PL = { id: string; name: string; is_public: boolean; user_id: string };

/** Playlist de disques : écoute, liens d'achat Discogs ; son auteur la nomme, la rend publique et la partage par lien. */
export default function PlaylistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useT();
  const router = useRouter();
  const { session } = useSession();
  const [pl, setPl] = useState<PL | null | undefined>(undefined);
  const [items, setItems] = useState<PlaylistRecord[]>([]);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const mine = Boolean(pl && session?.user.id === pl.user_id);

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return setPl(null);
    const { data } = await sb.from("playlists").select("id,name,is_public,user_id").eq("id", id).maybeSingle();
    setPl((data as PL | null) ?? null);
    setName((data as PL | null)?.name ?? "");
    const r = await sb.from("playlist_items").select("ref,title,subtitle,url,price,release_id,video_id").eq("playlist_id", id).order("created_at", { ascending: true }).limit(500);
    setItems(((r.data ?? []) as Omit<PlaylistRecord, "bought" | "source_kind" | "source_id">[]).map((x) => ({ ...x, bought: false, source_kind: null, source_id: null })));
  }, [id]);
  useEffect(() => {
    void load();
  }, [load, session?.user.id]);

  async function patch(values: Partial<Pick<PL, "name" | "is_public">>) {
    await getSupabase()?.from("playlists").update(values).eq("id", id);
    void load();
  }
  async function remove() {
    if (!window.confirm(t("Supprimer cette playlist ?", "Delete this playlist?"))) return;
    await getSupabase()?.from("playlists").delete().eq("id", id);
    router.push("/favoris");
  }
  async function removeItem(ref: string) {
    setItems((l) => l.filter((x) => x.ref !== ref));
    await getSupabase()?.from("playlist_items").delete().eq("playlist_id", id).eq("ref", ref);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/playlist/${id}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* le lien reste dans la barre d'adresse */
    }
  }

  if (pl === undefined) return <div className="fav-page muted">{t("Chargement…", "Loading…")}</div>;
  if (pl === null) {
    return (
      <div className="fav-page">
        <BackButton fallback="/favoris" />
        <h1 className="display">{t("Playlist introuvable", "Playlist not found")}</h1>
        <p className="muted">{t("Elle n'existe pas, ou son auteur ne l'a pas rendue publique.", "It doesn't exist, or its author hasn't made it public.")}</p>
        <Link href="/" className="btn-ghost">{t("Accueil", "Home")}</Link>
      </div>
    );
  }
  return (
    <div className="fav-page">
      <Link href="/favoris?onglet=playlists" className="back-btn back-link"><BackIcon /><span>{t("Favoris", "Favourites")}</span></Link>
      <p className="hint">{t("Playlist", "Playlist")}{pl.is_public ? ` · ${t("publique", "public")}` : ` · ${t("privée", "private")}`}</p>
      <h1 className="display">{pl.name}</h1>
      <p className="muted">{items.length} {items.length > 1 ? t("disques", "records") : t("disque", "record")}</p>
      {mine && (
        <div className="pl-head">
          <button className={`chip${pl.is_public ? " is-selected" : ""}`} aria-pressed={pl.is_public} onClick={() => void patch({ is_public: !pl.is_public })}>{pl.is_public ? t("Publique", "Public") : t("Privée", "Private")}</button>
          {pl.is_public && <button className="chip" onClick={() => void copy()}>{copied ? t("Lien copié", "Link copied") : t("Copier le lien", "Copy link")}</button>}
          <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) void patch({ name: name.trim().slice(0, 80) }); }} style={{ display: "flex", gap: 6 }}>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label={t("Nom de la playlist", "Playlist name")} />
            <button className="btn-ghost pl-icon" type="submit" aria-label={t("Renommer", "Rename")} title={t("Renommer", "Rename")}><PencilIcon /></button>
          </form>
          <button className="btn-ghost pl-icon" onClick={() => void remove()} aria-label={t("Supprimer la playlist", "Delete playlist")} title={t("Supprimer la playlist", "Delete playlist")}><TrashIcon /></button>
        </div>
      )}
      {items.length === 0 ? (
        <p className="muted">{t("Aucun disque pour l'instant. Touche « ＋ » dans le Digger pour en ajouter.", "No records yet. Tap “＋” in the Digger to add some.")}</p>
      ) : (
        <>
          <FavPlaylist records={items} playLabel={t("Écouter la playlist", "Play the playlist")} />
          {mine && (
            <div style={{ marginTop: 12 }}>
              <button className={`btn-ghost pl-icon${editing ? " is-selected" : ""}`} aria-expanded={editing} onClick={() => setEditing((v) => !v)} aria-label={t("Retirer des disques", "Remove records")} title={t("Retirer des disques", "Remove records")}><TrashIcon /></button>
              {editing && items.map((r) => (
                <div key={r.ref} className="pl-row"><span>{r.title}</span><button className="btn-ghost pl-icon" onClick={() => void removeItem(r.ref)} aria-label={`${t("Retirer", "Remove")} ${r.title}`} title={t("Retirer", "Remove")}><TrashIcon /></button></div>
              ))}
            </div>
          )}
        </>
      )}
      <p className="hint" style={{ marginTop: 18 }}>Data provided by Discogs. {t("Prix et disponibilité : voir l'annonce Discogs. Banger Tunes n'est pas affilié à Discogs.", "Price and availability: see the Discogs listing. Banger Tunes is not affiliated with Discogs.")}</p>
    </div>
  );
}
