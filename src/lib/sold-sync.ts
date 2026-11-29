/** Numéro d'annonce Discogs d'un lien d'achat (https://www.discogs.com/sell/item/123456789), sinon null. */
export function listingIdFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return /\/sell\/item\/(\d+)/.exec(url)?.[1] ?? null;
}

type Row = { id: string; sold: boolean; sale_mode: string; discogs_url: string | null; imported_at?: string | null };

/**
 * Disques importés du bac qui ne sont plus à vendre chez le vendeur : leur annonce a disparu de l'inventaire complet.
 * (Un disque ajouté à la main n'est jamais jugé : on ne sait pas chez quel vendeur il est.)
 */
export function soldCandidates(rows: Row[], liveListingIds: Set<string>): string[] {
  return rows
    .filter((r) => !r.sold && r.sale_mode === "online" && r.imported_at)
    .filter((r) => {
      const id = listingIdFromUrl(r.discogs_url);
      return id !== null && !liveListingIds.has(id);
    })
    .map((r) => r.id);
}
