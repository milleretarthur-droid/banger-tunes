"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";

export type FavKind = "live" | "mix" | "record";
export type FavInput = {
  kind: FavKind;
  /** Live / mix : son identifiant ; disque : lien Discogs, sinon « artiste — titre ». */
  ref: string;
  title: string;
  subtitle?: string | null;
  /** Page du site (live, mix) ou annonce Discogs (disque). */
  url?: string | null;
  price?: number | null;
  djId?: string | null;
  /** Pour un disque : le live ou le mix où il a été entendu (le DJ voit ainsi l'impact de son passage). */
  sourceKind?: "live" | "mix" | null;
  sourceId?: string | null;
  /** Disque venant du Digger : fiche Discogs et vidéo, pour pouvoir le réécouter dans la playlist. */
  releaseId?: number | null;
  videoId?: string | null;
  /** Vendeur Discogs du disque (pour regrouper les envois). */
  seller?: string | null;
};

type Ctx = {
  ready: boolean;
  loggedIn: boolean;
  has: (kind: FavKind, ref: string) => boolean;
  toggle: (item: FavInput) => Promise<string | null>;
};

const FavoritesContext = createContext<Ctx>({ ready: false, loggedIn: false, has: () => false, toggle: async () => null });
export const useFavorites = () => useContext(FavoritesContext);

const key = (kind: string, ref: string) => `${kind}|${ref}`;

/** Favoris du visiteur connecté (lives, mixes, disques souhaités), chargés une seule fois pour tout le site. */
export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { session, ready } = useSession();
  const userId = session?.user.id ?? null;
  const [keys, setKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !userId) {
      setKeys(new Set());
      return;
    }
    let cancelled = false;
    sb.from("favorites")
      .select("kind,ref")
      .limit(2000)
      .then(({ data }) => {
        if (!cancelled) setKeys(new Set(((data ?? []) as { kind: string; ref: string }[]).map((r) => key(r.kind, r.ref))));
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const toggle = useCallback(
    async (item: FavInput): Promise<string | null> => {
      const sb = getSupabase();
      if (!sb || !userId) return "login";
      const k = key(item.kind, item.ref);
      const on = keys.has(k);
      // Mise à jour immédiate, annulée si la base refuse.
      setKeys((cur) => {
        const next = new Set(cur);
        if (on) next.delete(k);
        else next.add(k);
        return next;
      });
      const { error } = on
        ? await sb.from("favorites").delete().eq("kind", item.kind).eq("ref", item.ref)
        : await sb.from("favorites").insert({
            kind: item.kind,
            ref: item.ref.slice(0, 500),
            title: item.title.slice(0, 200),
            subtitle: item.subtitle?.slice(0, 200) ?? null,
            url: item.url?.slice(0, 500) ?? null,
            price: item.price ?? null,
            dj_id: item.djId ?? null,
            source_kind: item.sourceKind ?? null,
            source_id: item.sourceId ?? null,
            release_id: item.releaseId ?? null,
            video_id: item.videoId ?? null,
            seller: item.seller?.slice(0, 100) ?? null,
          });
      if (error) {
        setKeys((cur) => {
          const next = new Set(cur);
          if (on) next.add(k);
          else next.delete(k);
          return next;
        });
        return error.message;
      }
      return null;
    },
    [keys, userId],
  );

  const value = useMemo<Ctx>(() => ({ ready, loggedIn: Boolean(userId), has: (kind, ref) => keys.has(key(kind, ref)), toggle }), [ready, userId, keys, toggle]);
  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}
