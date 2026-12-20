import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { clientIp, tooManyRequests } from "@/lib/rate-limit";
import { oauthConfigured, requestToken, seal } from "@/lib/discogs-oauth";

export const runtime = "nodejs";

/** Démarre la connexion : renvoie l'adresse d'autorisation Discogs vers laquelle le navigateur doit aller. */
export async function POST(req: Request) {
  if (tooManyRequests(clientIp(req), 10)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!oauthConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  try {
    const r = await requestToken();
    const { error } = await getSupabaseAdmin().from("discogs_links").upsert({ user_id: user.id, pending_token: r.token, pending_secret: seal(r.secret), pending_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return NextResponse.json({ url: r.authorizeUrl });
  } catch (e) {
    console.error("[discogs-connect]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "unavailable" }, { status: 502 });
  }
}
