"use client";

import { useCallback, useState } from "react";
import { useT } from "@/lib/i18n";
import { parseSellerUsername } from "@/lib/discogs-url";
import type { BacRecord } from "@/app/mes-mixes/[slug]/ImportBac";

const MAX_PAGES = 10; // 1 000 disques au plus

/** Charge le bac d'un vendeur Discogs (texte, prix, lien : jamais d'image) et le garde en direct pour l'éditeur. */
export function useBac() {
  const t = useT();
  const [items, setItems] = useState<BacRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** Dernier chargement réussi : vendeur lu, et inventaire lu en entier ou non. */
  const [loaded, setLoaded] = useState<{ seller: string; complete: boolean; at: number } | null>(null);

  const load = useCallback(
    /** Renvoie true si tout l'inventaire a été lu (jusqu'à 1 000 disques) : c'est la condition pour juger qu'un disque n'y est plus. */
    async (seller: string): Promise<boolean> => {
      const errorText: Record<string, string> = {
        not_configured: t("Le bac n'est pas encore activé sur ce site (clés Discogs manquantes).", "The crate is not enabled on this site yet (Discogs keys missing)."),
        not_found: t("Vendeur introuvable, ou inventaire privé ou vide.", "Seller not found, or inventory private or empty."),
        rate_limited: t("Trop de demandes pour le moment. Réessaie dans une minute.", "Too many requests right now. Try again in a minute."),
        unavailable: t("Discogs ne répond pas pour le moment. Réessaie dans un instant.", "Discogs is not responding right now. Try again shortly."),
      };
      const username = parseSellerUsername(seller);
      if (!username) {
        setError(t("Écris ton nom de vendeur Discogs ou colle l'adresse de ta page vendeur.", "Enter your Discogs seller name or paste your seller page address."));
        return false;
      }
      setError(null);
      setLoading(true);
      setItems([]);
      const all: BacRecord[] = [];
      let ok = true;
      let pages = 1;
      try {
        for (let page = 1; page <= Math.min(pages, MAX_PAGES); page++) {
          setProgress(`${page} / ${Math.min(pages, MAX_PAGES)}`);
          const res = await fetch(`/api/discogs/inventory?username=${encodeURIComponent(username)}&page=${page}`);
          const data = (await res.json().catch(() => null)) as { error?: string; pages?: number; items?: BacRecord[] } | null;
          if (!res.ok || !data?.items) {
            setError(errorText[data?.error ?? "unavailable"] ?? errorText.unavailable);
            ok = false;
            break;
          }
          pages = data.pages ?? 1;
          for (const it of data.items) all.push({ listingId: it.listingId, artist: it.artist, title: it.title, price: it.price, currency: it.currency, url: it.url });
          setItems([...all]);
        }
      } catch {
        setError(errorText.unavailable);
        ok = false;
      } finally {
        setLoading(false);
        setProgress("");
      }
      const complete = ok && pages <= MAX_PAGES && all.length > 0;
      setLoaded({ seller: username, complete, at: Date.now() });
      return complete;
    },
    [t],
  );

  return { items, loading, progress, error, load, loaded };
}
