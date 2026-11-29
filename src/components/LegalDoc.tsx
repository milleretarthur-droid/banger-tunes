import { getT } from "@/lib/i18n-server";

export type LegalSection = { id?: string; hFr: string; hEn: string; fr: string[]; en: string[] };

export const LEGAL_UPDATED = { fr: "29 novembre 2026", en: "29 November 2026" };

/** Page légale : titre, date, sections numérotées. Texte français ; version anglaise fournie. */
export default async function LegalDoc({ titleFr, titleEn, sections }: { titleFr: string; titleEn: string; sections: LegalSection[] }) {
  const { t, lang } = await getT();
  return (
    <div className="regie legal">
      <h1 className="display">{t(titleFr, titleEn)}</h1>
      <p className="muted" style={{ margin: "8px 0 24px" }}>{t("Dernière mise à jour", "Last updated")} : {LEGAL_UPDATED[lang]}</p>
      {sections.map((s, i) => (
        <section key={i} id={s.id}>
          <h2>{i + 1}. {t(s.hFr, s.hEn)}</h2>
          {(lang === "en" ? s.en : s.fr).map((p, j) => <p key={j}>{p}</p>)}
        </section>
      ))}
    </div>
  );
}
