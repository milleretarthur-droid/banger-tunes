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
        { href: "/explorer?statut=en_cours", label: t("Lives", "Lives") },
        { href: "/explorer?statut=termine", label: "Replays" },
        { href: "/explorer?type=mix", label: "Mix" },
        { href: "/digger", label: "Digger" },
        { href: "/radio", label: t("Radio", "Radio") },
        { href: "/explorer", label: t("Tout explorer", "Explore everything") },
      ]}
    />
  );
}
