import { notFound } from "next/navigation";
import { getMixBySlug, getMixTracks } from "@/lib/data";
import MixView from "@/app/mix/[slug]/MixView";
import LiveOverlay from "@/components/LiveOverlay";

export const dynamic = "force-dynamic";

/** Clic sur un mix depuis l'accueil, l'explorateur… : le mix s'ouvre en overlay par-dessus la page. */
export default async function MixModal({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const mix = await getMixBySlug(slug);
  if (!mix) notFound();
  const { dj, ...row } = mix;
  const tracks = await getMixTracks(mix.id);
  return (
    <LiveOverlay href={`/mix/${slug}`} label="Mix">
      <MixView mix={row} dj={dj} tracks={tracks} />
    </LiveOverlay>
  );
}
