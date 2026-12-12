import { NextResponse, type NextRequest } from "next/server";
import { fillMissingCovers } from "@/lib/covers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tâche planifiée (Vercel Cron, une fois par jour) : cherche la pochette des disques qui n'en ont pas (MusicBrainz / Cover Art Archive). */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET non configuré." }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  try {
    return NextResponse.json(await fillMissingCovers(40, 50_000));
  } catch {
    return NextResponse.json({ error: "Recherche des pochettes impossible." }, { status: 500 });
  }
}
