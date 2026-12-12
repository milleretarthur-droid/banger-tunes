import type { Metadata } from "next";
import Link from "next/link";
import { MixCard } from "@/components/MixCard";
import { getRecentMixes } from "@/lib/data";
import { getLang, getT } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    title: "Mixes",
    description: en
      ? "Every mix shared by Banger Tunes DJs and record shops, with the records to buy."
      : "Tous les mixes partagés par les DJ et magasins de Banger Tunes, avec les disques à acheter.",
  };
}

export default async function MixesPage() {
  const { t } = await getT();
  const mixes = await getRecentMixes(200);
  return (
    <div className="list-page">
      <header className="list-head">
        <h1 className="display">Mixes</h1>
        <p className="muted">{t("Les derniers mixes des DJ et des magasins, avec chaque disque à acheter.", "The latest mixes from DJs and record shops, with every record to buy.")}</p>
      </header>
      {mixes.length > 0 ? (
        <div className="card-grid">
          {mixes.map((m) => (
            <MixCard key={m.id} mix={m} djName={m.dj?.name} />
          ))}
        </div>
      ) : (
        <p className="empty">
          {t("Aucun mix pour le moment.", "No mixes yet.")} <Link href="/" className="link">{t("Retour à l'accueil", "Back to home")}</Link>
        </p>
      )}
    </div>
  );
}
