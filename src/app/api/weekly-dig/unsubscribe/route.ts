import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const page = (msg: string) =>
  new NextResponse(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Weekly Dig</title><body style="font-family:sans-serif;background:#0e0e0c;color:#f1ece0;padding:40px"><h1>${msg}</h1><p><a style="color:#ff3b24" href="/">Retour à Banger Tunes</a></p>`, { headers: { "content-type": "text/html; charset=utf-8" } });

/** Désinscription du Weekly Dig en un clic, depuis le lien de l'e-mail. */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("t") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(token)) return page("Lien invalide.");
  try {
    const { data } = await getSupabaseAdmin().from("email_prefs").update({ weekly_dig: false, updated_at: new Date().toISOString() }).eq("token", token).select("user_id");
    return page(data && data.length > 0 ? "C'est fait : tu ne recevras plus le Weekly Dig." : "Lien invalide ou déjà utilisé.");
  } catch {
    return page("Désinscription impossible pour le moment. Réessaie plus tard.");
  }
}
