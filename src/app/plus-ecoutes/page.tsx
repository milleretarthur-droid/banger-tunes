import type { Metadata } from "next";
import Link from "next/link";
import { BackIcon } from "@/components/Icons";
import { RecordRow } from "@/components/RecordCard";
import { getPlayedRecords, topPlayed } from "@/lib/records";
import { getLang, getT } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    title: en ? "Most played" : "Les plus écoutés",
    description: en
      ? "The records Banger Tunes DJs play the most, in lives and mixes."
      : "Les disques que les DJ de Banger Tunes passent le plus, en live et en mix.",
  };
}

export default async function TopPage() {
  const { lang, t } = await getT();
  const top = topPlayed(await getPlayedRecords(), 100);
  return (
    <div className="list-page">
      <Link href="/" className="back-btn back-link"><BackIcon /><span>{t("Accueil", "Home")}</span></Link>
      <header className="list-head">
        <h1 className="display">{t("Les plus écoutés", "Most played")}</h1>
        <p className="muted">{t("Les disques les plus passés par les DJ, en live et en mix.", "The records DJs play the most, in lives and mixes.")}</p>
      </header>
      {top.length > 0 ? (
        <ol className="rec-list">
          {top.map((r, i) => <RecordRow key={r.key} record={r} rank={i + 1} lang={lang} />)}
        </ol>
      ) : (
        <p className="empty">{t("Aucun disque joué pour le moment.", "No records played yet.")}</p>
      )}
    </div>
  );
}
