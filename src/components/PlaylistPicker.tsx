"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";
import { useFavorites, type FavInput } from "./FavoritesProvider";

type PL = { id: string; name: string };

/** Bouton « ＋ » : range un disque dans la wantlist ou dans l'une de ses playlists (ou en crée une). */
export default function PlaylistPicker({ item }: { item: FavInput }) {
  const t = useT();
  const path = usePathname();
  const { session, ready } = useSession();
  const { has, toggle } = useFavorites();
  const userId = session?.user.id ?? null;
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState<PL[]>([]);
  const [inIds, setInIds] = useState<Set<string>>(new Set());
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !userId) return;
    const [p, i] = await Promise.all([
      sb.from("playlists").select("id,name").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
      sb.from("playlist_items").select("playlist_id").eq("ref", item.ref),
    ]);
    setLists((p.data as PL[] | null) ?? []);
    setInIds(new Set(((i.data ?? []) as { playlist_id: string }[]).map((r) => r.playlist_id)));
  }, [userId, item.ref]);
  useEffect(() => {
    if (open) void load();
  }, [open, load]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const n = e.target as Node;
      if (box.current && !box.current.contains(n) && !pop.current?.contains(n)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [open]);

  const row = (playlistId: string) => ({
    playlist_id: playlistId,
    ref: item.ref.slice(0, 500),
    title: item.title.slice(0, 200),
    subtitle: item.subtitle?.slice(0, 200) ?? null,
    url: item.url?.slice(0, 500) ?? null,
    price: item.price ?? null,
    release_id: item.releaseId ?? null,
    video_id: item.videoId ?? null,
    seller: item.seller?.slice(0, 100) ?? null,
  });
  const limitMsg = (m: string) => (m.includes("Limite") ? m : t("Action impossible pour le moment.", "Could not do that right now."));

  async function toggleList(id: string) {
    const sb = getSupabase();
    if (!sb) return;
    setErr(null);
    const on = inIds.has(id);
    setInIds((s) => {
      const n = new Set(s);
      if (on) n.delete(id);
      else n.add(id);
      return n;
    });
    const { error } = on ? await sb.from("playlist_items").delete().eq("playlist_id", id).eq("ref", item.ref) : await sb.from("playlist_items").insert(row(id));
    if (error) {
      setErr(limitMsg(error.message));
      void load();
    }
  }
  async function create() {
    const sb = getSupabase();
    const n = name.trim();
    if (!sb || !n) return;
    setErr(null);
    const { data, error } = await sb.from("playlists").insert({ name: n.slice(0, 80) }).select("id,name").single();
    if (error || !data) return setErr(limitMsg(error?.message ?? ""));
    const p = data as PL;
    setName("");
    setLists((l) => [p, ...l]);
    const ins = await sb.from("playlist_items").insert(row(p.id));
    if (!ins.error) setInIds((s) => new Set(s).add(p.id));
  }

  if (ready && !session) {
    return <Link className="fav-btn fav-icon" href={`/connexion?mode=inscription&next=${encodeURIComponent(path || "/")}`} title={t("Ajouter à une playlist · crée un compte gratuit", "Add to a playlist · create a free account")} aria-label={t("Ajouter à une playlist", "Add to a playlist")}>＋</Link>;
  }
  return (
    <div className="pl-picker" ref={box}>
      <button type="button" className="fav-btn fav-icon" aria-haspopup="dialog" aria-expanded={open} onClick={() => {
        const r = box.current?.getBoundingClientRect();
        if (r) setPos({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) });
        setOpen((v) => !v);
      }} title={t("Ajouter à une playlist", "Add to a playlist")} aria-label={t("Ajouter à une playlist", "Add to a playlist")}>＋</button>
      {open && createPortal(
        <div className={`pl-pop${window.innerWidth <= 700 ? " pl-sheet" : ""}`} ref={pop} style={window.innerWidth <= 700 || !pos ? undefined : { top: pos.top, right: pos.right }} role="dialog" aria-label={t("Ajouter à une playlist", "Add to a playlist")}>
          <strong>{t("Ajouter à une playlist", "Add to a playlist")}</strong>
          <label><input type="checkbox" checked={has(item.kind, item.ref)} onChange={async () => setErr((await toggle(item)) === "login" ? t("Connecte-toi d'abord.", "Log in first.") : null)} /> {t("Wantlist", "Wantlist")}</label>
          {lists.map((l) => (
            <label key={l.id}><input type="checkbox" checked={inIds.has(l.id)} onChange={() => void toggleList(l.id)} /> {l.name}</label>
          ))}
          <form onSubmit={(e) => { e.preventDefault(); void create(); }}>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={t("Nouvelle playlist", "New playlist")} aria-label={t("Nom de la nouvelle playlist", "New playlist name")} />
            <button className="btn" type="submit" disabled={!name.trim()}>＋</button>
          </form>
          {err && <span className="error" role="alert">{err}</span>}
          <Link href="/favoris" className="hint">{t("Gérer mes playlists", "Manage my playlists")}</Link>
        </div>,
        document.body,
      )}
    </div>
  );
}
