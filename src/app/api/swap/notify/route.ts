import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { escapeHtml, sendEmail, siteUrl } from "@/lib/email";
import { clientIp, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";

/** Prévient par e-mail l'autre membre d'un échange (nouvelle proposition, nouveau message, changement d'état). Aucun contenu de message n'est envoyé. */
export async function POST(req: Request) {
  if (tooManyRequests(clientIp(req), 20)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { proposalId?: string; kind?: string } | null;
  const id = body?.proposalId;
  const kind = body?.kind === "message" || body?.kind === "status" ? body.kind : "proposal";
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const admin = getSupabaseAdmin();
  const { data: p } = await admin.from("swap_proposals").select("id,from_user,to_user,status").eq("id", id).maybeSingle();
  if (!p || (p.from_user !== user.id && p.to_user !== user.id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const otherId = p.from_user === user.id ? p.to_user : p.from_user;
  const [{ data: other }, { data: me }] = await Promise.all([admin.auth.admin.getUserById(otherId), admin.from("swap_profiles").select("display_name").eq("user_id", user.id).maybeSingle()]);
  const to = other.user?.email;
  if (!to) return NextResponse.json({ ok: false });
  const who = me?.display_name ?? "Un membre";
  const url = `${siteUrl()}/echanger/proposition/${id}`;
  const subject = kind === "proposal" ? `${who} te propose un échange de vinyles` : kind === "message" ? `Nouveau message de ${who} sur votre échange` : `Votre échange avec ${who} a changé d'état`;
  const text = `${subject}.\n\nOuvre l'échange : ${url}\n\nBanger Tunes met en relation les membres ; les échanges se font entre eux.`;
  const html = `<p>${escapeHtml(subject)}.</p><p><a href="${escapeHtml(url)}">Ouvrir l'échange</a></p><p style="color:#777;font-size:12px">Banger Tunes met en relation les membres ; les échanges se font entre eux.</p>`;
  const ok = await sendEmail({ to, subject, html, text });
  return NextResponse.json({ ok });
}
