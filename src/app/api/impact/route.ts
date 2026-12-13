import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { clientIp, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Compte une vue ou un clic « acheter » sur un live ou un mix. Aucune donnée personnelle n'est enregistrée. */
export async function POST(req: NextRequest) {
  if (tooManyRequests(clientIp(req), 120)) return NextResponse.json({ ok: false }, { status: 429 });
  let b: { kind?: unknown; id?: unknown; event?: unknown; track?: unknown };
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const kind = b.kind === "live" || b.kind === "mix" ? b.kind : null;
  const event = b.event === "view" || b.event === "buy_click" ? b.event : null;
  const id = typeof b.id === "string" && UUID.test(b.id) ? b.id : null;
  const track = typeof b.track === "string" && b.track.trim() ? b.track.trim().slice(0, 200) : null;
  if (!kind || !event || !id) return NextResponse.json({ ok: false }, { status: 400 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ ok: false }, { status: 503 });
  const { error } = await getSupabaseAdmin().from("impact_events").insert({ kind, target_id: id, event, track: event === "buy_click" ? track : null });
  if (error) {
    console.error("impact", error.message);
    return NextResponse.json({ ok: false }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
