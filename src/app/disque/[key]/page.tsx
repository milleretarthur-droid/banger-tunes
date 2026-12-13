import type { Metadata } from "next";
import RecordBody, { findRecord } from "./RecordBody";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const r = await findRecord((await params).key);
  return { title: r ? `${r.title} — ${r.artist}` : "Disque" };
}

export default function RecordPage({ params }: { params: Promise<{ key: string }> }) {
  return <RecordBody params={params} />;
}
