import type { Metadata } from "next";
import { getLives, getRecentMixes } from "@/lib/data";
import ExplorerView from "./ExplorerView";
import { getLang } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    title: en ? "Explore lives" : "Explorer les lives",
    description: en
      ? "Search for a style, a DJ or a record shop. Live, upcoming and replayed sets, as a list or on a map."
      : "Cherche un style, un DJ ou un magasin de vinyles. Lives en direct, à venir et replays, sur une liste ou une carte.",
  };
}

export default async function ExplorerPage({ searchParams }: { searchParams: Promise<{ statut?: string; type?: string }> }) {
  const { statut, type } = await searchParams;
  // Liens directs (menu Explorer, anciens liens) : ils pré-cochent le filtre « Type ».
  const initialTypes =
    type === "live" ? ["en_cours", "a_venir"]
    : type === "replay" || statut === "termine" ? ["replay"]
    : type === "mix" ? ["mix", "auto"]
    : statut === "en_cours" ? ["en_cours"]
    : statut === "a_venir" ? ["a_venir"]
    : [];
  const [lives, mixes] = await Promise.all([getLives(), getRecentMixes(300)]);
  return <ExplorerView key={initialTypes.join(",")} lives={lives} mixes={mixes} initialTypes={initialTypes} />;
}
