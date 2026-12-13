import RecordBody, { findRecord } from "@/app/disque/[key]/RecordBody";
import LiveOverlay from "@/components/LiveOverlay";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

/** Clic sur un disque (les plus joués, derniers joués) : la fiche s'ouvre en overlay par-dessus l'accueil. */
export default async function RecordModal({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!(await findRecord(key))) notFound();
  return (
    <LiveOverlay href={`/disque/${key}`} label="Disque">
      <RecordBody params={params} />
    </LiveOverlay>
  );
}
