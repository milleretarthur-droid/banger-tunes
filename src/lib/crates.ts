import { cache } from "react";
import { getSupabase } from "./supabase";
import { parseSellerUsername } from "./discogs-url";

/** Un bac publié : le vendeur Discogs d'un DJ ou d'un magasin du site. */
export type PublishedCrate = { name: string; slug: string; seller: string; kind: "dj" | "store" };

/**
 * Bacs publiés sur le site : les profils de DJ et de magasins qui ont renseigné leur vendeur Discogs (à la création
 * du compte ou plus tard dans leur profil). Ils alimentent automatiquement le Digger et la Radio, sans autre action.
 * Les comptes suspendus sont exclus ; un même vendeur n'apparaît qu'une fois.
 */
export const getPublishedCrates = cache(async (limit = 80): Promise<PublishedCrate[]> => {
  const sb = getSupabase();
  if (!sb) return [];
  const { data } = await sb
    .from("djs")
    .select("name,slug,kind,discogs_url,suspended")
    .not("discogs_url", "is", null)
    .eq("suspended", false)
    .order("created_at", { ascending: false })
    .limit(limit);
  const seen = new Set<string>();
  const out: PublishedCrate[] = [];
  for (const d of (data ?? []) as { name: string; slug: string; kind: "dj" | "store"; discogs_url: string | null }[]) {
    const seller = d.discogs_url ? parseSellerUsername(d.discogs_url) : null;
    if (!seller || seen.has(seller.toLowerCase())) continue;
    seen.add(seller.toLowerCase());
    out.push({ name: d.name, slug: d.slug, seller, kind: d.kind });
  }
  return out;
});
