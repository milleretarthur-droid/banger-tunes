"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n";

/** Deux onglets : « Mes favoris » et « Mes vendeurs » (les vendeurs suivis vivent dans la rubrique favoris). */
export default function FavTabs({ active }: { active: "favoris" | "vendeurs" }) {
  const t = useT();
  return (
    <div className="tabs fav-tabs" role="tablist" aria-label={t("Favoris", "Favourites")}>
      <Link href="/favoris" role="tab" aria-selected={active === "favoris"} className={`tab${active === "favoris" ? " is-active" : ""}`}>{t("Favoris", "Favourites")}</Link>
      <Link href="/suivis" role="tab" aria-selected={active === "vendeurs"} className={`tab${active === "vendeurs" ? " is-active" : ""}`}>{t("Mes vendeurs", "My sellers")}</Link>
    </div>
  );
}
