"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n";

export type FavTab = "disques" | "vendeurs" | "playlists" | "lives";

/** Quatre onglets de la rubrique Favoris : Disques (wantlist), Vendeurs suivis, Playlists, Lives et mixes. */
export default function FavTabs({ active, counts = {} }: { active: FavTab; counts?: Partial<Record<FavTab, number>> }) {
  const t = useT();
  const tabs: { id: FavTab; href: string; label: string }[] = [
    { id: "disques", href: "/favoris", label: t("Disques", "Records") },
    { id: "vendeurs", href: "/suivis", label: t("Vendeurs", "Sellers") },
    { id: "playlists", href: "/favoris?onglet=playlists", label: "Playlists" },
    { id: "lives", href: "/favoris?onglet=lives", label: t("Lives", "Lives") },
  ];
  return (
    <div className="tabs fav-tabs" role="tablist" aria-label={t("Favoris", "Favourites")}>
      {tabs.map((x) => (
        <Link key={x.id} href={x.href} role="tab" aria-selected={active === x.id} className={`tab${active === x.id ? " is-active" : ""}`}>
          {x.label}{counts[x.id] !== undefined ? <span className="fav-tab-n"> {counts[x.id]}</span> : null}
        </Link>
      ))}
    </div>
  );
}
