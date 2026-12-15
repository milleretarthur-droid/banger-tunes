import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { escapeHtml, sendEmail, siteUrl } from "@/lib/email";
import { DiscogsError, getInventory } from "@/lib/discogs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_SELLERS = 150;
const dateFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

/**
 * Tâche planifiée (Vercel Cron, une fois par semaine) : le « Weekly Dig », pour les personnes qui l'ont demandé.
 * Nouveautés des vendeurs suivis (mis en vente depuis 7 jours) et lives de la semaine. Aucune donnée Discogs n'est conservée.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET non configuré." }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ error: "Clé service_role manquante." }, { status: 503 });
  if (!process.env.RESEND_API_KEY || !process.env.ALERT_FROM_EMAIL) return NextResponse.json({ skipped: "RESEND_API_KEY ou ALERT_FROM_EMAIL manquant : aucun email envoyé." });

  try {
    const sb = getSupabaseAdmin();
    const base = siteUrl();
    const now = new Date();
    const weekAgo = now.getTime() - 7 * 86_400_000;

    const { data: prefsRaw } = await sb.from("email_prefs").select("user_id,token").eq("weekly_dig", true).limit(2000);
    const prefs = (prefsRaw ?? []) as { user_id: string; token: string }[];
    if (prefs.length === 0) return NextResponse.json({ sent: 0, users: 0 });

    const { data: followsRaw } = await sb.from("seller_follows").select("user_id,seller").in("user_id", prefs.map((p) => p.user_id)).limit(20000);
    const followsBy = new Map<string, string[]>();
    for (const f of (followsRaw ?? []) as { user_id: string; seller: string }[]) followsBy.set(f.user_id, [...(followsBy.get(f.user_id) ?? []), f.seller]);

    // Nouveautés par vendeur (un appel par vendeur, mis en cache une heure).
    const sellers = [...new Set([...followsBy.values()].flat())].slice(0, MAX_SELLERS);
    const news = new Map<string, number>();
    for (const s of sellers) {
      try {
        const inv = await getInventory(s, 1);
        news.set(s, inv.items.filter((it) => it.posted && Date.parse(it.posted) > weekAgo).length);
      } catch (e) {
        if (e instanceof DiscogsError && e.code === "rate_limited") break;
      }
    }

    const { data: livesRaw } = await sb
      .from("lives")
      .select("id,title,scheduled_at,dj:djs(name,suspended)")
      .eq("status", "a_venir")
      .gte("scheduled_at", now.toISOString())
      .lte("scheduled_at", new Date(now.getTime() + 7 * 86_400_000).toISOString())
      .order("scheduled_at", { ascending: true })
      .limit(5);
    type LiveRow = { id: string; title: string; scheduled_at: string; dj: { name: string; suspended: boolean } | { name: string; suspended: boolean }[] | null };
    const lives = ((livesRaw ?? []) as unknown as LiveRow[])
      .map((l) => ({ ...l, dj: Array.isArray(l.dj) ? l.dj[0] ?? null : l.dj }))
      .filter((l) => !l.dj?.suspended);

    let sent = 0;
    let failed = 0;
    for (const p of prefs) {
      const mine = (followsBy.get(p.user_id) ?? []).map((s) => ({ seller: s, n: news.get(s) ?? 0 })).filter((x) => x.n > 0);
      if (mine.length === 0 && lives.length === 0) continue;
      const { data: u } = await sb.auth.admin.getUserById(p.user_id);
      const to = u?.user?.email;
      if (!to) continue;
      const stop = `${base}/api/weekly-dig/unsubscribe?t=${p.token}`;
      const sellerHtml = mine.map((x) => `<li><strong>${escapeHtml(x.seller)}</strong> : ${x.n >= 100 ? "100+" : x.n} nouveaux disques · <a href="${base}/digger/${encodeURIComponent(x.seller)}">Voir le bac</a></li>`).join("");
      const liveHtml = lives.map((l) => `<li><strong>${escapeHtml(l.dj?.name ?? "Un DJ")}</strong> — ${escapeHtml(l.title)}<br>${escapeHtml(dateFmt.format(new Date(l.scheduled_at)))} · <a href="${base}/live/${l.id}">Voir le live</a></li>`).join("");
      const html =
        `<p>Ton Weekly Dig Banger Tunes :</p>` +
        (mine.length ? `<h3>Chez tes vendeurs suivis</h3><ul>${sellerHtml}</ul>` : "") +
        (lives.length ? `<h3>Cette semaine en live</h3><ul>${liveHtml}</ul>` : "") +
        `<p style="color:#777;font-size:12px">Tu reçois cet e-mail parce que tu as activé le Weekly Dig. <a href="${stop}" style="color:#777">Ne plus le recevoir</a> · Data provided by Discogs.</p>`;
      const text =
        `Ton Weekly Dig Banger Tunes\n\n` +
        (mine.length ? `Chez tes vendeurs suivis :\n${mine.map((x) => `• ${x.seller} : ${x.n >= 100 ? "100+" : x.n} nouveaux disques ${base}/digger/${encodeURIComponent(x.seller)}`).join("\n")}\n\n` : "") +
        (lives.length ? `Cette semaine en live :\n${lives.map((l) => `• ${l.dj?.name ?? "Un DJ"} — ${l.title} (${dateFmt.format(new Date(l.scheduled_at))}) ${base}/live/${l.id}`).join("\n")}\n\n` : "") +
        `Ne plus recevoir le Weekly Dig : ${stop}\n`;
      if (await sendEmail({ to, subject: "Ton Weekly Dig", html, text })) sent++;
      else failed++;
    }
    return NextResponse.json({ sent, failed, users: prefs.length });
  } catch (err) {
    console.error("cron weekly-dig", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Envoi impossible." }, { status: 500 });
  }
}
