/**
 * Tarifs affichés sur le site. Le montant réellement débité est celui défini dans Stripe :
 * les deux doivent rester identiques (voir README).
 * Mêmes tarifs pour les DJ et les magasins de vinyles.
 *
 * Gratuit pour tout le monde : écouter, explorer, Digger, radio, mixes en illimité.
 * Pour les DJ et magasins : 3 lives offerts, puis
 *  - Formule 1 : packs de 5 lives (achat unique, les lives n'expirent pas) ;
 *  - Formule 2 : abonnement, lives illimités, au mois ou à l'année avec remise.
 */
export const PRICING = {
  freeLives: 3,
  packCents: 1000,
  packLives: 5,
  monthlyCents: 1500,
  /** 15 € x 12 mois, moins 5 % */
  annualCents: 17100,
} as const;

export function eur(cents: number, lang: "fr" | "en" = "fr"): string {
  return new Intl.NumberFormat(lang === "en" ? "en-GB" : "fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}
