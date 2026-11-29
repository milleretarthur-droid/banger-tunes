import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/admin-server";
import { ALL_KEYS } from "@/lib/pilotage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Réponses enregistrées du tableau de bord Pilotage. */
export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;
  const { data, error } = await ctx.sb.from("pilotage").select("key,answer,note");
  return NextResponse.json({ rows: data ?? [], tableMissing: Boolean(error) });
}

/** Enregistre la réponse et/ou la note d'une ligne. Seules les clés connues sont acceptées. */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;
  const body = (await req.json().catch(() => null)) as { key?: unknown; answer?: unknown; note?: unknown } | null;
  const key = typeof body?.key === "string" ? body.key : "";
  if (!ALL_KEYS.has(key)) return NextResponse.json({ error: "Clé inconnue." }, { status: 400 });
  const patch: Record<string, string | null> = {};
  for (const f of ["answer", "note"] as const) {
    const v = body?.[f];
    if (v === undefined) continue;
    if (v !== null && typeof v !== "string") return NextResponse.json({ error: "Valeur invalide." }, { status: 400 });
    const t = v === null ? "" : v.trim();
    if (t.length > 2000) return NextResponse.json({ error: "Texte trop long (2 000 caractères)." }, { status: 400 });
    patch[f] = t || null;
  }
  const { error } = await ctx.sb.from("pilotage").upsert({ key, ...patch, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) {
    console.error("pilotage", error.message);
    return NextResponse.json({ error: "Enregistrement impossible : le SQL du lot 21 a-t-il été lancé ?" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
