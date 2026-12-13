"use client";

import NavMenu from "@/components/NavMenu";
import { CrateIcon } from "@/components/NavIcons";
import { useT } from "@/lib/i18n";

/** « Explorer » : accès direct aux lives, replays, mixes, Digger et radio. */
export default function NavExplorer() {
  const t = useT();
  return (
    <NavMenu
      icon={<CrateIcon />}
      label={t("Explorer", "Explore")}
      items={[
        { href: "/explorer?statut=en_cours", label: t("Lives", "Lives"), hint: t("En direct maintenant", "Live now") },
        { href: "/explorer?statut=termine", label: "Replays", hint: t("À réécouter", "Listen again") },
        { href: "/explorer?type=mix", label: "Mix", hint: t("Mixes avec leurs disques", "Mixes with their records") },
        { href: "/digger", label: "Digger", hint: t("Le bac d'un vendeur", "A seller's crate") },
        { href: "/radio", label: t("Radio", "Radio"), hint: t("Les bacs s'enchaînent", "Crates chain on their own") },
        { href: "/explorer", label: t("Tout explorer", "Explore everything"), hint: t("Carte, styles, villes", "Map, styles, cities") },
      ]}
    />
  );
}
