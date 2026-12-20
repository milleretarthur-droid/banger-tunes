"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CrateIcon } from "@/components/NavIcons";
import { useT } from "@/lib/i18n";

/** « Explorer » : lien direct vers /explorer (plus de sous-menu ; les filtres se règlent sur la page). */
export default function NavExplorer() {
  const t = useT();
  const path = usePathname() || "/";
  const on = path === "/explorer" || path.startsWith("/explorer/");
  return (
    <Link href="/explorer" className="nav-icon" aria-current={on ? "page" : undefined}>
      <CrateIcon />
      <span>{t("Explorer", "Explore")}</span>
    </Link>
  );
}
