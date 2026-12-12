import type { Metadata } from "next";
import Link from "next/link";
import { LiveCard } from "@/components/LiveCard";
import { getLives } from "@/lib/data";
import { getLang, getT } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    title: en ? "Lives" : "Lives",
    description: en
      ? "Live now, coming up and replays: every Banger Tunes DJ set, with each record on screen."
      : "En ce moment, à venir et replays : tous les sets Banger Tunes, chaque disque à l'écran.",
  };
}

export default async function LivesPage() {
  const { lang, t } = await getT();
  const lives = await getLives();
  const enCours = lives.filter((l) => l.status === "en_cours");
  const aVenir = lives
    .filter((l) => l.status === "a_venir")
    .sort((a, b) => (a.scheduled_at ?? "9999").localeCompare(b.scheduled_at ?? "9999"));
  const replays = lives.filter((l) => l.status === "termine");

  return (
    <div className="list-page">
      <header className="list-head">
        <h1 className="display">Lives</h1>
        <nav className="quick-chips list-chips" aria-label={t("Rubriques", "Sections")}>
          {enCours.length > 0 && <a href="#en-direct" className="chip chip-live"><span className="dot" />{t("En ce moment", "On now")}</a>}
          <a href="#a-venir" className="chip">{t("À venir", "Coming up")}</a>
          <a href="#replays" className="chip">Replays</a>
          <Link href="/explorer" className="chip">{t("Carte et filtres", "Map and filters")}</Link>
        </nav>
      </header>

      {enCours.length > 0 && (
        <section className="list-section" id="en-direct">
          <h2 className="display">{t("En ce moment", "On now")}</h2>
          <div className="card-grid">
            {enCours.map((l) => <LiveCard key={l.id} live={l} lang={lang} />)}
          </div>
        </section>
      )}

      <section className="list-section" id="a-venir">
        <h2 className="display">{t("À venir", "Coming up")}</h2>
        {aVenir.length > 0 ? (
          <div className="card-grid">
            {aVenir.map((l) => <LiveCard key={l.id} live={l} lang={lang} />)}
          </div>
        ) : (
          <p className="empty">{t("Aucun live programmé pour le moment.", "No lives scheduled at the moment.")}</p>
        )}
      </section>

      <section className="list-section" id="replays">
        <h2 className="display">Replays</h2>
        {replays.length > 0 ? (
          <div className="card-grid">
            {replays.map((l) => <LiveCard key={l.id} live={l} lang={lang} />)}
          </div>
        ) : (
          <p className="empty">{t("Pas encore de replay.", "No replays yet.")}</p>
        )}
      </section>
    </div>
  );
}
