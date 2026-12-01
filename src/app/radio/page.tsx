import type { Metadata } from "next";
import { discogsConfigured } from "@/lib/discogs";
import { parseSellerUsername } from "@/lib/discogs-url";
import { getSupabase } from "@/lib/supabase";
import RadioClient from "./RadioClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Radio de bacs — plusieurs bacs, écoute en continu" };

type Props = { searchParams: Promise<{ bacs?: string; style?: string; n?: string }> };

export default async function RadioPage({ searchParams }: Props) {
  const q = await searchParams;
  // Bacs connus du site : profils de DJ et de magasins qui ont renseigné leur vendeur Discogs.
  const sb = getSupabase();
  const { data } = sb
    ? await sb.from("djs").select("name,discogs_url,suspended").not("discogs_url", "is", null).eq("suspended", false).limit(80)
    : { data: [] as { name: string; discogs_url: string | null }[] };
  const seen = new Set<string>();
  const known: { name: string; seller: string }[] = [];
  for (const d of (data ?? []) as { name: string; discogs_url: string | null }[]) {
    const seller = d.discogs_url ? parseSellerUsername(d.discogs_url) : null;
    if (seller && !seen.has(seller.toLowerCase())) {
      seen.add(seller.toLowerCase());
      known.push({ name: d.name, seller });
    }
  }
  const initial = (q.bacs ?? "").split(",").map((x) => parseSellerUsername(x)).filter((x): x is string => Boolean(x)).slice(0, 8);
  const n = Math.min(10, Math.max(1, Math.floor(Number(q.n)) || 4));
  return <RadioClient known={known} configured={discogsConfigured()} initial={{ bacs: initial, style: (q.style ?? "").slice(0, 40), n }} />;
}
