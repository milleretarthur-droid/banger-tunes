import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { siteUrl } from "@/lib/email";
import { accessToken, oauthConfigured, seal, unseal, userGet } from "@/lib/discogs-oauth";

export const runtime = "nodejs";

/**
 * Retour de Discogs pour la connexion : Discogs prouve qui est la personne (OAuth).
 * Compte existant lié à ce nom Discogs → on la connecte ; sinon on crée un compte auditeur lié à Discogs.
 * La session est ouverte côté navigateur avec un jeton à usage unique, passé dans le fragment (#) de l'adresse.
 */
export async function GET(req: Request) {
  const fail = (r: string) => {
    const res = NextResponse.redirect(`${siteUrl()}/connexion?discogs=${r}`);
    res.cookies.delete({ name: "bt_dg_login", path: "/api/discogs/login" });
    return res;
  };
  const u = new URL(req.url);
  const token = u.searchParams.get("oauth_token"), verifier = u.searchParams.get("oauth_verifier");
  if (!token || !verifier) return fail("refuse");
  if (!oauthConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return fail("indisponible");
  try {
    const cookie = req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith("bt_dg_login="))?.slice("bt_dg_login=".length);
    const plain = cookie ? unseal(decodeURIComponent(cookie)) : null;
    const st = plain ? (JSON.parse(plain) as { t: string; s: string; n: string }) : null;
    if (!st || st.t !== token) return fail("expire");

    const acc = await accessToken(token, st.s, verifier);
    const me = await userGet<{ id?: number; username?: string }>("/oauth/identity", acc.token, acc.secret);
    if (!me.username || !me.id) return fail("erreur");

    const admin = getSupabaseAdmin();
    const { data: link } = await admin.from("discogs_links").select("user_id").eq("discogs_username", me.username).limit(1).maybeSingle();
    const email = `discogs-${me.id}@discogs.banger-tunes.com`; // adresse technique, sans boîte mail
    let userId: string | null = link?.user_id ?? null;
    let loginEmail = email;
    if (userId) {
      const { data } = await admin.auth.admin.getUserById(userId);
      if (!data.user?.email) return fail("erreur");
      loginEmail = data.user.email;
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { discogs_username: me.username, signup_via: "discogs" } });
      if (error && !/already|registered|exists/i.test(error.message)) throw new Error(error.message);
      userId = data?.user?.id ?? null;
      if (!userId) {
        const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        userId = list?.users.find((x) => x.email === email)?.id ?? null;
      }
      if (!userId) throw new Error("compte introuvable");
    }
    // Garde le lien Discogs (nom + jetons chiffrés), comme « Connecter Discogs » dans Mon compte.
    const { error: upErr } = await admin.from("discogs_links").upsert({
      user_id: userId, discogs_username: me.username, access_token: seal(acc.token), access_secret: seal(acc.secret),
      pending_token: null, pending_secret: null, pending_at: null, updated_at: new Date().toISOString(),
    });
    if (upErr) throw new Error(upErr.message);

    const { data: gl, error: glErr } = await admin.auth.admin.generateLink({ type: "magiclink", email: loginEmail });
    const hashed = gl?.properties?.hashed_token;
    if (glErr || !hashed) throw new Error(glErr?.message ?? "lien de session manquant");
    const res = NextResponse.redirect(`${siteUrl()}/connexion${st.n ? `?next=${encodeURIComponent(st.n)}` : ""}#dg=${encodeURIComponent(hashed)}`);
    res.cookies.delete({ name: "bt_dg_login", path: "/api/discogs/login" });
    return res;
  } catch (e) {
    console.error("[discogs-login-callback]", e instanceof Error ? e.message : e);
    return fail("erreur");
  }
}
