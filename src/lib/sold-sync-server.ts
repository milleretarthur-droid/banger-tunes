import { getInventory, parseSellerUsername } from "./discogs";
import { getSupabaseAdmin } from "./supabase-admin";
import { listingIdFromUrl, soldCandidates } from "./sold-sync";

const MAX_PAGES = 10;

/**
 * Passe en « Vendu » les disques importés du bac dont l'annonce a disparu de l'inventaire Discogs du vendeur.
 * Prudence : un inventaire illisible, vide ou de plus de 1 000 disques n'est jamais utilisé (on ne marque rien).
 */
export async function syncSoldAll(): Promise<{ djs: number; checked: number; marked: number; skipped: string[] }> {
  const sb = getSupabaseAdmin();
  const { data: djs, error } = await sb.from("djs").select("id,discogs_url").not("discogs_url", "is", null);
  if (error) throw error;
  const out = { djs: 0, checked: 0, marked: 0, skipped: [] as string[] };
  for (const dj of (djs ?? []) as { id: string; discogs_url: string }[]) {
    const username = parseSellerUsername(dj.discogs_url);
    if (!username) continue;
    out.djs++;
    const live = new Set<string>();
    let complete = true;
    try {
      let pages = 1;
      for (let page = 1; page <= Math.min(pages, MAX_PAGES); page++) {
        const inv = await getInventory(username, page);
        pages = inv.pages;
        for (const it of inv.items) {
          const id = listingIdFromUrl(it.url);
          if (id) live.add(id);
        }
      }
      if (pages > MAX_PAGES) complete = false;
    } catch {
      complete = false;
    }
    if (!complete || live.size === 0) {
      out.skipped.push(username);
      continue;
    }
    const { data: mixes } = await sb.from("mixes").select("id").eq("dj_id", dj.id);
    const mixIds = ((mixes ?? []) as { id: string }[]).map((m) => m.id);
    if (mixIds.length === 0) continue;
    const { data: rows } = await sb.from("mix_tracks").select("id,sold,sale_mode,discogs_url,imported_at").in("mix_id", mixIds).eq("sold", false).not("imported_at", "is", null);
    const list = (rows ?? []) as { id: string; sold: boolean; sale_mode: string; discogs_url: string | null; imported_at: string | null }[];
    out.checked += list.length;
    const ids = soldCandidates(list, live);
    if (ids.length > 0) {
      const { error: upErr } = await sb.from("mix_tracks").update({ sold: true }).in("id", ids);
      if (!upErr) out.marked += ids.length;
    }
  }
  return out;
}
