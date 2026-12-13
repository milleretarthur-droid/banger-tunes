import type { Metadata } from "next";
import { PRICING, eur } from "@/lib/pricing";
import CheckoutButton from "./CheckoutButton";
import CreatorGate from "@/components/CreatorGate";
import { getLang, getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    title: en ? "Plans and pricing" : "Tarifs",
    robots: { index: false, follow: false },
    description: en
      ? "Publish your lives on Banger Tunes: 3 free lives, then live packs or an unlimited subscription. Same prices for DJs and record shops."
      : "Publie tes lives sur Banger Tunes : 3 lives offerts, puis packs de lives ou abonnement illimité. Mêmes tarifs pour les DJ et les magasins de vinyles.",
  };
}

export default async function TarifsPage() {
  const { lang, t } = await getT();
  const annualPerMonth = PRICING.annualCents / 12;
  const annualSaving = PRICING.monthlyCents * 12 - PRICING.annualCents;

  return (
    <CreatorGate next="/tarifs" what={t("Offres et tarifs", "Plans and pricing")}>
    <div className="section">
      <div className="section-head">
        <h1 className="display" style={{ fontSize: "clamp(36px, 6vw, 64px)" }}>
          {t("Tarifs", "Pricing")}
        </h1>
      </div>
      <p className="muted pricing-intro">
        {t("Pour les auditeurs, tout est gratuit : écouter, explorer, le Digger, la radio et les favoris. Pour les DJ et les magasins, les mixes sont gratuits et illimités.", "For listeners, everything is free: listening, exploring, the Digger, the radio and favourites. For DJs and record shops, mixes are free and unlimited.")}{" "}
        <strong>{t(`Tes ${PRICING.freeLives} premiers lives sont offerts.`, `Your first ${PRICING.freeLives} lives are free.`)}</strong>{" "}
        {t("Ensuite, choisis ta formule : les tarifs sont les mêmes pour les DJ et les magasins de vinyles.", "After that, pick a plan: prices are the same for DJs and record shops.")}
      </p>

      <div className="pricing-grid">
        <section className="price-card">
          <h2 className="price-name">{t("Formule 1 · Packs de lives", "Plan 1 · Live packs")}</h2>
          <p className="price-amount display">{eur(PRICING.packCents, lang)}</p>
          <p className="price-unit">{t(`par pack de ${PRICING.packLives} lives`, `per pack of ${PRICING.packLives} lives`)}</p>
          <ul className="price-list">
            <li>{t("Tu paies uniquement quand tu en as besoin", "You only pay when you need it")}</li>
            <li>{t("Jusqu'à 10 packs dans le même paiement", "Up to 10 packs in a single payment")}</li>
            <li>{t("Les lives achetés n'expirent pas", "Purchased lives never expire")}</li>
          </ul>
          <CheckoutButton plan="pack" label={t("Acheter un pack de 5 lives", "Buy a pack of 5 lives")} />
        </section>

        <section className="price-card">
          <h2 className="price-name">{t("Formule 2 · Mensuel", "Plan 2 · Monthly")}</h2>
          <p className="price-amount display">{eur(PRICING.monthlyCents, lang)}</p>
          <p className="price-unit">{t("par mois", "per month")}</p>
          <ul className="price-list">
            <li>{t("Lives illimités", "Unlimited lives")}</li>
            <li>{t("Paiement automatique chaque mois", "Automatic payment every month")}</li>
            <li>{t("Résiliable à tout moment", "Cancel at any time")}</li>
          </ul>
          <CheckoutButton plan="monthly" label={t("S'abonner au mois", "Subscribe monthly")} />
        </section>

        <section className="price-card price-card-featured">
          <p className="price-badge">−5 %</p>
          <h2 className="price-name">{t("Formule 2 · Annuel", "Plan 2 · Yearly")}</h2>
          <p className="price-amount display">{eur(PRICING.annualCents, lang)}</p>
          <p className="price-unit">{t("par an, soit", "per year, i.e.")} {eur(annualPerMonth, lang)} {t("par mois", "per month")}</p>
          <ul className="price-list">
            <li>{t("Lives illimités", "Unlimited lives")}</li>
            <li>{eur(annualSaving, lang)} {t("d'économie par rapport à 12 mois d'abonnement mensuel", "saved compared with 12 months of monthly subscription")}</li>
            <li>{t("Résiliable à tout moment, valable jusqu'à la fin de la période payée", "Cancel at any time, valid until the end of the paid period")}</li>
          </ul>
          <CheckoutButton plan="annual" label={t("S'abonner à l'année", "Subscribe yearly")} highlight />
        </section>
      </div>

      <p className="muted pricing-foot">
        {t("Paiement sécurisé par Stripe.", "Secure payment by Stripe.")}
      </p>
    </div>
    </CreatorGate>
  );
}
