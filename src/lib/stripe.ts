import Stripe from "stripe";

export type Plan = "pack" | "monthly" | "annual";

let client: Stripe | null = null;

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY manquante");
  client ??= new Stripe(key);
  return client;
}

export function priceIdFor(plan: Plan): string | null {
  const id =
    plan === "pack"
      ? process.env.STRIPE_PRICE_PACK
      : plan === "monthly"
        ? process.env.STRIPE_PRICE_MONTHLY
        : process.env.STRIPE_PRICE_ANNUAL;
  return id || null;
}

export function planForPriceId(priceId: string): Plan | null {
  if (priceId === process.env.STRIPE_PRICE_PACK) return "pack";
  if (priceId === process.env.STRIPE_PRICE_MONTHLY) return "monthly";
  if (priceId === process.env.STRIPE_PRICE_ANNUAL) return "annual";
  return null;
}

export function isPlan(value: unknown): value is Plan {
  return value === "pack" || value === "monthly" || value === "annual";
}
