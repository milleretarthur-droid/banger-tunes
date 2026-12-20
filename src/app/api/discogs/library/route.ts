import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth-server";
import { getLink, libraryPage } from "@/lib/discogs-link";
import { clientIp, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";

/** Une page de la collection ou de la wantlist Discogs de l'utilisateur (lecture en direct). */
export async function GET(req: Request) {
  if (tooManyRequests(clientIp(req), 60)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const u = new URL(req.url);
  const what = u.searchParams.get("what") === "wantlist" ? "wantlist" : "collection";
  const page = Math.min(50, Math.max(1, Number(u.searchParams.get("page")) || 1));
  const link = await getLink(user.id);
  if (!link) return NextResponse.json({ error: "not_connected" }, { status: 409 });
  try {
    return NextResponse.json(await libraryPage(link, what, page), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[discogs-library]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "unavailable" }, { status: 502 });
  }
}
