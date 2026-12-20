import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { siteUrl } from "@/lib/email";
import { accessToken, oauthConfigured, seal, unseal, userGet } from "@/lib/discogs-oauth";

export const runtime = "nodejs";

/** Retour de Discogs : échange le jeton temporaire contre le jeton définitif, puis enregistre la liaison. */
export async function GET(req: Request) {
  const back = (r: string) => NextResponse.redirect(`${siteUrl()}/compte?discogs=${r}`);
  const u = new URL(req.url);
  const token = u.searchParams.get("oauth_token"), verifier = u.searchParams.get("oauth_verifier");
  if (!token || !verifier) return back("refuse");
  if (!oauthConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return back("erreur");
  try {
    const admin = getSupabaseAdmin();
    const { data: row } = await admin.from("discogs_links").select("user_id,pending_secret,pending_at").eq("pending_token", token).maybeSingle();
    const age = row?.pending_at ? Date.now() - new Date(row.pending_at).getTime() : Infinity;
    const pendingSecret = row?.pending_secret ? unseal(row.pending_secret) : null;
    if (!row || !pendingSecret || age > 3600_000) return back("expire");
    const acc = await accessToken(token, pendingSecret, verifier);
    const me = await userGet<{ username?: string }>("/oauth/identity", acc.token, acc.secret);
    const { error } = await admin.from("discogs_links").update({
      discogs_username: me.username ?? null,
      access_token: seal(acc.token),
      access_secret: seal(acc.secret),
      pending_token: null, pending_secret: null, pending_at: null,
      updated_at: new Date().toISOString(),
    }).eq("user_id", row.user_id);
    if (error) throw new Error(error.message);
    return back("ok");
  } catch (e) {
    console.error("[discogs-callback]", e instanceof Error ? e.message : e);
    return back("erreur");
  }
}
