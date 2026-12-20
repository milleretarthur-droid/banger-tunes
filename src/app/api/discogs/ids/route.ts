import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth-server";
import { getLink, libraryPage } from "@/lib/discogs-link";
import { clientIp, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";
const MAX_PAGES = 10;

/** Numéros de disques de la collection et de la wantlist (pour les pastilles « Tu l'as déjà » / « Dans ta wantlist »). Lecture en direct, rien n'est conservé. */
export async function GET(req: Request) {
  if (tooManyRequests(clientIp(req), 6)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const link = await getLink(user.id);
  if (!link) return NextResponse.json({ connected: false, collection: [], wantlist: [] });
  async function ids(what: "collection" | "wantlist") {
    const out: number[] = [];
    let pages = 1;
    for (let p = 1; p <= Math.min(pages, MAX_PAGES); p++) {
      const r = await libraryPage(link!, what, p);
      pages = r.pages;
      out.push(...r.items.map((i) => i.releaseId));
    }
    return out;
  }
  try {
    const [collection, wantlist] = await Promise.all([ids("collection"), ids("wantlist")]);
    return NextResponse.json({ connected: true, collection, wantlist }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[discogs-ids]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "unavailable" }, { status: 502 });
  }
}
