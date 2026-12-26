import { NextResponse } from "next/server";
import { clientIp, tooManyRequests } from "@/lib/rate-limit";
import { oauthConfigured, requestToken, seal } from "@/lib/discogs-oauth";
import { siteUrl } from "@/lib/email";

export const runtime = "nodejs";

/** Connexion avec Discogs : envoie le navigateur sur Discogs ; le jeton temporaire reste dans un cookie chiffré. */
export async function GET(req: Request) {
  const fail = (r: string) => NextResponse.redirect(`${siteUrl()}/connexion?discogs=${r}`);
  if (tooManyRequests(clientIp(req), 10)) return fail("limite");
  if (!oauthConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return fail("indisponible");
  const next = new URL(req.url).searchParams.get("next") ?? "";
  try {
    const r = await requestToken("/api/discogs/login/callback");
    const res = NextResponse.redirect(r.authorizeUrl);
    res.cookies.set("bt_dg_login", seal(JSON.stringify({ t: r.token, s: r.secret, n: next.startsWith("/") && !next.startsWith("//") ? next.slice(0, 200) : "" })), {
      httpOnly: true, secure: true, sameSite: "lax", path: "/api/discogs/login", maxAge: 900,
    });
    return res;
  } catch (e) {
    console.error("[discogs-login]", e instanceof Error ? e.message : e);
    return fail("indisponible");
  }
}
