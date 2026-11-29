import { NextResponse, type NextRequest } from "next/server";
import { syncSoldAll } from "@/lib/sold-sync-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tâche planifiée (Vercel Cron, une fois par jour) : marque « Vendu » les disques importés qui ne sont plus dans le bac Discogs du vendeur. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET non configuré." }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ error: "Clé service_role manquante." }, { status: 503 });
  try {
    return NextResponse.json(await syncSoldAll());
  } catch {
    return NextResponse.json({ error: "Synchronisation impossible." }, { status: 500 });
  }
}
