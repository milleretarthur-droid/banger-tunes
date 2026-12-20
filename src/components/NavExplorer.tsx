"use client";

import NavMenu from "@/components/NavMenu";
import { CrateIcon } from "@/components/NavIcons";
import { useT } from "@/lib/i18n";

/** « Explorer » : accès direct aux lives, replays, mixes, Digger et radio. */
/** Même sur la page Explorer : un clic sur une entrée du menu remet les filtres de l'Explorer sur ce type (le lien seul ne change rien s'il pointe sur la page déjà ouverte). */
const preset = (types: string[]) => () => window.dispatchEvent(new CustomEvent("bt:explorer-preset", { detail: types }));

export default function NavExplorer() {
  const t = useT();
  return (
    <NavMenu
      icon={<CrateIcon />}
      label={t("Explorer", "Explore")}
      items={[
        { href: "/explorer?type=live", label: t("Lives", "Lives"), onClick: preset(["en_cours", "a_venir"]) },
        { href: "/explorer?type=replay", label: "Replays", onClick: preset(["replay"]) },
        { href: "/explorer?type=mix", label: "Mix", onClick: preset(["mix", "auto"]) },
        { href: "/digger", label: "Digger" },
        { href: "/radio", label: t("Radio", "Radio") },
        { href: "/echanger", label: "Swapper" },
        { href: "/explorer", label: t("Tout explorer", "Explore everything"), onClick: preset([]) },
      ]}
    />
  );
}
