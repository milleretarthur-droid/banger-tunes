import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { buttonBlock, loadTemplate, renderEmail } from "@/lib/email-templates";
import { sendEmail, siteUrl } from "@/lib/email";
import { getLang } from "@/lib/i18n-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Email de bienvenue : envoyé une seule fois, à l'adresse du compte, juste après la création du profil DJ ou magasin.
 * La langue suit celle du visiteur (choix D8). Un profil déjà accueilli (welcome_sent_at renseigné) ne reçoit rien de plus.
 */
export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user?.email) return NextResponse.json({ error: "Non connecté." }, { status: 401 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ skipped: "service_role manquante" });
  try {
    const sb = getSupabaseAdmin();
    const { data: dj } = await sb.from("djs").select("id,name,kind,suspended").eq("user_id", user.id).maybeSingle();
    if (!dj || dj.suspended) return NextResponse.json({ skipped: "pas de profil" });

    // On « réserve » l'envoi d'abord : deux appels en même temps n'envoient qu'un email.
    const { data: claimed, error } = await sb.from("djs").update({ welcome_sent_at: new Date().toISOString() }).eq("id", dj.id).is("welcome_sent_at", null).select("id");
    if (error || !claimed || claimed.length === 0) return NextResponse.json({ skipped: "déjà envoyé ou colonne absente" });

    const lang = await getLang();
    const key = dj.kind === "store" ? "welcome_store" : "welcome_dj";
    const tpl = await loadTemplate(sb, key, lang);
    const mail = renderEmail(tpl, { dj_name: String(dj.name) }, { button: buttonBlock(tpl.button_label || (lang === "en" ? "Go to My space" : "Aller dans Mon espace"), `${siteUrl()}/regie`) });
    const ok = await sendEmail({ to: user.email, ...mail });
    if (!ok) await sb.from("djs").update({ welcome_sent_at: null }).eq("id", dj.id);
    return NextResponse.json({ ok });
  } catch (err) {
    console.error("welcome", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Envoi impossible." }, { status: 500 });
  }
}
