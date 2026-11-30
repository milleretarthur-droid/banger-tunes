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
  const [items, days] = await Promise.all([
    ctx.sb.from("agent_journal").select("id,day,agent,title,summary,body,status,note,created_at,updated_at").eq("day", day).order("agent").order("created_at"),
    ctx.sb.from("agent_journal").select("day,status").order("day", { ascending: false }).limit(400),
  ]);
  if (items.error) return NextResponse.json({ items: [], day, days: [], tableMissing: true });
  const perDay = new Map<string, { total: number; toValidate: number }>();
  for (const r of (days.data ?? []) as { day: string; status: string }[]) {
    const e = perDay.get(r.day) ?? { total: 0, toValidate: 0 };
    e.total += 1;
    if (r.status === "a_valider") e.toValidate += 1;
    perDay.set(r.day, e);
  }
  return NextResponse.json({
    items: items.data ?? [], day, today: parisToday(), tableMissing: false,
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
  const body = (await req.json().catch(() => null)) as { id?: unknown; status?: unknown; note?: unknown; action?: unknown; day?: unknown } | null;
  const now = new Date().toISOString();

  if (body?.action === "validate_all") {
    const day = typeof body.day === "string" && DAY.test(body.day) ? body.day : parisToday();
    const { data, error } = await ctx.sb.from("agent_journal").update({ status: "valide", updated_at: now }).eq("day", day).eq("status", "a_valider").select("id");
    if (error) return NextResponse.json({ error: "Validation impossible." }, { status: 500 });
    return NextResponse.json({ ok: true, count: data?.length ?? 0 });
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
