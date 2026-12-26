"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeartIcon } from "@/components/NavIcons";
import { useT } from "@/lib/i18n";

/** Favoris : un cœur dans le menu du haut (favoris et vendeurs suivis). */
export default function NavFavoris() {
  const t = useT();
  const path = usePathname() || "/";
  const on = path === "/favoris" || path === "/suivis";
  return (
    <Link href="/favoris" className="nav-icon nav-favoris" aria-current={on ? "page" : undefined}>
      <HeartIcon />
      <span>{t("Favoris", "Favourites")}</span>
    </Link>
  );
}
