"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { useFavorites, type FavInput } from "./FavoritesProvider";
import { HeartIcon } from "./Icons";

/** Cœur : met un live, un mix ou un disque en favori (wantlist pour un disque). Sans compte, mène à l'inscription. */
export default function FavoriteButton({ item, variant = "pill", className = "" }: { item: FavInput; variant?: "pill" | "icon"; className?: string }) {
  const t = useT();
  const path = usePathname();
  const { ready, loggedIn, has, toggle } = useFavorites();
  const [err, setErr] = useState<string | null>(null);
  const on = has(item.kind, item.ref);
  const record = item.kind === "record";
  const label = record
    ? on ? t("Dans ma wantlist", "In my wantlist") : t("Ma wantlist", "Wantlist")
    : on ? t("Dans mes favoris", "In my favourites") : t("Favori", "Favourite");
  const hint = record ? t("Ajouter à ma wantlist", "Add to my wantlist") : t("Ajouter à mes favoris", "Add to my favourites");
  const cls = `fav-btn fav-${variant}${on ? " is-on" : ""} ${className}`.trim();
  const heart = <HeartIcon on={on} />;
  const body = variant === "icon" ? <span aria-hidden className="fav-ico">{heart}</span> : <><span aria-hidden className="fav-ico">{heart}</span> {label}</>;

  if (ready && !loggedIn) {
    return (
      <Link className={cls} href={`/connexion?mode=inscription&next=${encodeURIComponent(path || "/")}`} title={`${hint} · ${t("crée un compte gratuit", "create a free account")}`} aria-label={hint}>
        {body}
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        className={cls}
        aria-pressed={on}
        aria-label={on ? label : hint}
        title={on ? label : hint}
        onClick={async () => setErr(await toggle(item))}
      >
        {body}
      </button>
      {err && err !== "login" && <span className="error" role="alert">{t("Action impossible pour le moment.", "Could not do that right now.")}</span>}
    </>
  );
}
