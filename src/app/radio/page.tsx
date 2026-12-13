import type { Metadata } from "next";
import { discogsConfigured } from "@/lib/discogs";
import { parseSellerUsername } from "@/lib/discogs-url";
import { getPublishedCrates } from "@/lib/crates";
import RadioClient from "./RadioClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Radio de bacs — plusieurs bacs, écoute en continu" };

type Props = { searchParams: Promise<{ bacs?: string; style?: string; n?: string }> };

export default async function RadioPage({ searchParams }: Props) {
  const q = await searchParams;
  // Bacs connus du site : profils de DJ et de magasins qui ont renseigné leur vendeur Discogs (ajoutés automatiquement).
  const known = (await getPublishedCrates()).map((c) => ({ name: c.name, seller: c.seller }));
  const initial = (q.bacs ?? "").split(",").map((x) => parseSellerUsername(x)).filter((x): x is string => Boolean(x)).slice(0, 8);
  const n = Math.min(10, Math.max(1, Math.floor(Number(q.n)) || 4));
  return <RadioClient known={known} configured={discogsConfigured()} initial={{ bacs: initial, style: (q.style ?? "").slice(0, 40), n }} />;
}
