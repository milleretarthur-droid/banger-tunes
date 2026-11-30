import { NextResponse, type NextRequest } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { parseSellerUsername } from "@/lib/discogs-url";
import { clientIp, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";

type TrackRow = { mix_id: string; title: string; artist: string; discogs_url: string | null; sold: boolean };
type MixRow = { id: string; title: string; slug: string; style: string | null; dj: { name: string; slug: string; discogs_url: string | null; suspended: boolean } | null };

const clean = (v: string | null, max: number) => (v ?? "").trim().slice(0, max);
/** Nom d'artiste sans le numéro Discogs « (2) » ni les caractères de filtre (% _ * \\ "). */
const artistKey = (v: string) => v.replace(/\s*\(\d+\)\s*$/, "").replace(/[%_*\\"]/g, "").trim();

/**
 * « Creuser à partir de ce disque » : des disques passés dans les mêmes mixes ou dans des mixes du même style, des mixes et des bacs de DJ.
 * Uniquement des données déjà publiques du site (mixes et listes de disques des DJ) : aucune analyse audio, aucun appel à Discogs.
 */
export async function GET(req: NextRequest) {
  if (tooManyRequests(clientIp(req))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const sb = getSupabase();
  if (!sb) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const p = req.nextUrl.searchParams;
  const listing = /^\d{1,12}$/.test(p.get("listing") ?? "") ? (p.get("listing") as string) : null;
  const artist = artistKey(clean(p.get("artist"), 80));
  const seller = parseSellerUsername(p.get("seller") ?? "");
  if (!listing && !artist) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  // 1. Les mixes où ce disque (ou cet artiste) passe déjà.
  const ors = [listing ? `discogs_url.ilike.%/sell/item/${listing}` : null, artist ? `artist.ilike."${artist}"` : null].filter(Boolean).join(",");
  const { data: hits, error } = await sb.from("mix_tracks").select("mix_id,title,artist,discogs_url,sold").or(ors).limit(60);
  if (error) return NextResponse.json({ error: "unavailable" }, { status: 502 });
  const seedMixIds = [...new Set(((hits ?? []) as TrackRow[]).map((h) => h.mix_id))].slice(0, 20);
  if (seedMixIds.length === 0) return NextResponse.json({ mixes: [], records: [], djs: [] }, { headers: { "Cache-Control": "public, s-maxage=300" } });

  const { data: seedMixes } = await sb.from("mixes").select("id,title,slug,style,dj:djs(name,slug,discogs_url,suspended)").in("id", seedMixIds);
  const seeds = ((seedMixes ?? []) as unknown as MixRow[]).filter((m) => m.dj && !m.dj.suspended);
  const styles = [...new Set(seeds.map((m) => m.style).filter((s): s is string => Boolean(s)))].slice(0, 3);

  // 2. Les mixes du même style.
  let styleMixes: MixRow[] = [];
  if (styles.length > 0) {
    const { data } = await sb.from("mixes").select("id,title,slug,style,dj:djs(name,slug,discogs_url,suspended)").in("style", styles).limit(30);
    styleMixes = ((data ?? []) as unknown as MixRow[]).filter((m) => m.dj && !m.dj.suspended);
  }
  const mixById = new Map<string, MixRow>();
  for (const m of [...seeds, ...styleMixes]) mixById.set(m.id, m);
  const seedSet = new Set(seeds.map((m) => m.id));

  // 3. Les disques de ces mixes, sauf le disque de départ, les « Vendu » et les doublons.
  const { data: tr } = await sb.from("mix_tracks").select("mix_id,title,artist,discogs_url,sold").in("mix_id", [...mixById.keys()]).eq("sold", false).not("discogs_url", "is", null).limit(300);
  const self = (r: TrackRow) => (listing && r.discogs_url?.includes(`/sell/item/${listing}`)) || (artist && r.artist.toLowerCase() === artist.toLowerCase());
  const seen = new Set<string>();
  const records = ((tr ?? []) as TrackRow[])
    .filter((r) => r.discogs_url && !self(r) && !seen.has(r.discogs_url) && seen.add(r.discogs_url))
    .map((r) => {
      const m = mixById.get(r.mix_id)!;
      return { title: r.title, artist: r.artist, url: r.discogs_url as string, reason: seedSet.has(r.mix_id) ? "mix" : "style", mix: { title: m.title, slug: m.slug }, dj: m.dj?.name ?? "" };
    })
    .sort((a, b) => (a.reason === b.reason ? 0 : a.reason === "mix" ? -1 : 1))
    .slice(0, 12);

  // 4. Les mixes et les bacs de DJ à creuser (hors le bac déjà ouvert).
  const mixes = [...mixById.values()].slice(0, 6).map((m) => ({ title: m.title, slug: m.slug, style: m.style, dj: m.dj?.name ?? "" }));
  const djMap = new Map<string, { name: string; slug: string; seller: string }>();
  for (const m of mixById.values()) {
    const s = m.dj?.discogs_url ? parseSellerUsername(m.dj.discogs_url) : null;
    if (m.dj && s && s !== seller && !djMap.has(m.dj.slug)) djMap.set(m.dj.slug, { name: m.dj.name, slug: m.dj.slug, seller: s });
  }
  return NextResponse.json({ mixes, records, djs: [...djMap.values()].slice(0, 6) }, { headers: { "Cache-Control": "public, s-maxage=300" } });
}
