import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { parseSellerUsername } from "@/lib/discogs-url";
import { clientIp, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";

const EVENTS = new Set(["listen_complete", "skip", "buy_click"]);

/**
 * Mesure d'usage minimale. Aucune donnée personnelle n'est enregistrée : ni adresse IP, ni identifiant.
 * Le navigateur n'appelle cette route qu'après un « Accepter » sur la bannière.
 */
export async function POST(req: NextRequest) {
  if (tooManyRequests(clientIp(req), 120)) return NextResponse.json({ ok: false }, { status: 429 });
  let body: { event?: unknown; seller?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const event = typeof body.event === "string" ? body.event : "";
  const seller = typeof body.seller === "string" ? parseSellerUsername(body.seller) : null;
  if (!EVENTS.has(event) || !seller) return NextResponse.json({ ok: false }, { status: 400 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ ok: false }, { status: 503 });
  const { error } = await getSupabaseAdmin().from("usage_events").insert({ event, seller });
  if (error) {
    console.error("usage", error.message);
    return NextResponse.json({ ok: false }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
