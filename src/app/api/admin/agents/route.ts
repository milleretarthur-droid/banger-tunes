import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/admin-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const parisToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date());

/** Journal des agents pour un jour (par défaut aujourd'hui, heure de Paris) + les jours récents pour naviguer. */
export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;
  const q = req.nextUrl.searchParams.get("day") ?? "";
  const day = DAY.test(q) ? q : parisToday();
  const [items, days, decisions] = await Promise.all([
    ctx.sb.from("agent_journal").select("id,day,agent,title,summary,body,status,note,created_at,updated_at").eq("day", day).order("agent").order("created_at"),
    ctx.sb.from("agent_journal").select("day,status").order("day", { ascending: false }).limit(400),
    ctx.sb.from("agent_decisions").select("id,day,agent,question,why,options,reco,answer,note,created_at,answered_at").order("created_at", { ascending: false }).limit(40),
  ]);
  if (items.error) return NextResponse.json({ items: [], day, days: [], tableMissing: true });
  // Fils de conversation (table du lot 31) : absente = fonction simplement masquée, sans casser le reste.
  const ids = ((items.data ?? []) as { id: string }[]).map((r) => r.id);
  const msgs = ids.length
    ? await ctx.sb.from("agent_messages").select("id,journal_id,author,body,created_at,read_at").in("journal_id", ids).order("created_at")
    : { data: [], error: null };
  const perDay = new Map<string, { total: number; toValidate: number }>();
  for (const r of (days.data ?? []) as { day: string; status: string }[]) {
    const e = perDay.get(r.day) ?? { total: 0, toValidate: 0 };
    e.total += 1;
    if (r.status === "a_valider") e.toValidate += 1;
    perDay.set(r.day, e);
  }
  return NextResponse.json({
    items: items.data ?? [], messages: msgs.error ? [] : msgs.data ?? [], messagesMissing: !!msgs.error, decisions: decisions.data ?? [], day, today: parisToday(), tableMissing: false,
    days: [...perDay.entries()].slice(0, 14).map(([d, v]) => ({ day: d, ...v })),
  });
}

/**
 * Validation par Arthur : { id, status: "valide" | "a_modifier" | "a_valider", note? } ou { action: "validate_all", day }.
 * Seul le CEO tranche : « valider tout » ne touche que les lignes « à valider ».
 */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;
  const body = (await req.json().catch(() => null)) as { id?: unknown; status?: unknown; note?: unknown; action?: unknown; day?: unknown; answer?: unknown } | null;
  const now = new Date().toISOString();

  if (body?.action === "validate_all") {
    const day = typeof body.day === "string" && DAY.test(body.day) ? body.day : parisToday();
    const { data, error } = await ctx.sb.from("agent_journal").update({ status: "valide", updated_at: now }).eq("day", day).eq("status", "a_valider").select("id");
    if (error) return NextResponse.json({ error: "Validation impossible." }, { status: 500 });
    return NextResponse.json({ ok: true, count: data?.length ?? 0 });
  }

  if (body?.action === "send_message") {
    const b = body as { journal_id?: unknown; text?: unknown };
    const jid = typeof b.journal_id === "string" ? b.journal_id : "";
    const text = typeof b.text === "string" ? b.text.trim() : "";
    if (!/^[0-9a-f-]{36}$/.test(jid)) return NextResponse.json({ error: "Livrable inconnu." }, { status: 400 });
    if (!text) return NextResponse.json({ error: "Message vide." }, { status: 400 });
    if (text.length > 4000) return NextResponse.json({ error: "Message trop long (4 000 caractères)." }, { status: 400 });
    const { data, error } = await ctx.sb.from("agent_messages").insert({ journal_id: jid, author: "Arthur", body: text }).select("id,journal_id,author,body,created_at,read_at").single();
    if (error) return NextResponse.json({ error: "Envoi impossible (lance supabase/lot31.sql)." }, { status: 500 });
    return NextResponse.json({ ok: true, message: data });
  }

  if (body?.action === "answer_decision") {
    const did = typeof body.id === "string" ? body.id : "";
    if (!/^[0-9a-f-]{36}$/.test(did)) return NextResponse.json({ error: "Décision inconnue." }, { status: 400 });
    const patch: Record<string, string | null> = {};
    for (const f of ["answer", "note"] as const) {
      const v = (body as Record<string, unknown>)[f];
      if (v === undefined) continue;
      if (v !== null && typeof v !== "string") return NextResponse.json({ error: "Valeur invalide." }, { status: 400 });
      const t = (v ?? "").trim();
      if (t.length > 2000) return NextResponse.json({ error: "Texte trop long (2 000 caractères)." }, { status: 400 });
      patch[f] = t || null;
    }
    if (patch.answer !== undefined) patch.answered_at = patch.answer ? now : null;
    const { error } = await ctx.sb.from("agent_decisions").update(patch).eq("id", did);
    if (error) return NextResponse.json({ error: "Enregistrement impossible." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const id = typeof body?.id === "string" ? body.id : "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Ligne inconnue." }, { status: 400 });
  const patch: Record<string, string | null> = { updated_at: now };
  if (body?.status !== undefined) {
    if (body.status !== "valide" && body.status !== "a_modifier" && body.status !== "a_valider") return NextResponse.json({ error: "Statut invalide." }, { status: 400 });
    patch.status = body.status;
  }
  if (body?.note !== undefined) {
    if (body.note !== null && typeof body.note !== "string") return NextResponse.json({ error: "Note invalide." }, { status: 400 });
    const t = (body.note ?? "").trim();
    if (t.length > 2000) return NextResponse.json({ error: "Note trop longue (2 000 caractères)." }, { status: 400 });
    patch.note = t || null;
  }
  const { error } = await ctx.sb.from("agent_journal").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: "Enregistrement impossible." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
