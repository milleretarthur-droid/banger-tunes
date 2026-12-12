import { NextResponse, type NextRequest } from "next/server";
import { getAbout } from "@/lib/wiki";
import { clientIp, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";

const clean = (v: string | null, max: number) => (v ?? "").replace(/\s*\(\d+\)\s*$/, "").trim().slice(0, max);

/** Infos sur l'artiste et l'album d'un disque, trouvées en ligne (Wikipédia). Aucune donnée personnelle, aucun appel à Discogs. */
export async function GET(req: NextRequest) {
  if (tooManyRequests(clientIp(req))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const p = req.nextUrl.searchParams;
  const artist = clean(p.get("artist"), 80);
  const album = clean(p.get("album"), 100);
  if (!artist) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const lang = p.get("lang") === "en" ? "en" : "fr";
  return NextResponse.json(await getAbout(artist, album, lang), { headers: { "Cache-Control": "public, s-maxage=86400" } });
}
