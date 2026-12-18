"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useT } from "@/lib/i18n";
import FavoriteButton from "./FavoriteButton";
import type { FavInput } from "./FavoritesProvider";

/** Une page (le Digger, la radio) peut proposer « Favori » dans la barre du bas du mobile. */
const BarCtx = createContext<(item: FavInput | null) => void>(() => {});
export const useBarFav = () => useContext(BarCtx);

export function MobileBarProvider({ children }: { children: ReactNode }) {
  const [fav, setFav] = useState<FavInput | null>(null);
  const set = useCallback((item: FavInput | null) => setFav(item), []);
  return (
    <BarCtx.Provider value={set}>
      {children}
      <MobileBar fav={fav} />
    </BarCtx.Provider>
  );
}

const HIDDEN = ["/regie", "/admin", "/connexion"];

/** Barre du bas sur mobile : Retour (ou Explorer), actions de la page, Menu. */
function MobileBar({ fav }: { fav: FavInput | null }) {
  const t = useT();
  const path = usePathname() || "/";
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    document.body.classList.toggle("has-mbar", !HIDDEN.some((p) => path.startsWith(p)));
    return () => document.body.classList.remove("has-mbar");
  }, [path]);
  if (HIDDEN.some((p) => path.startsWith(p))) return null;

  const home = path === "/";
  const back = () => (window.history.length > 1 ? router.back() : router.push("/"));
  const is = (p: string) => path === p || path.startsWith(p + "/");
  const links: { href: string; label: string }[] = [
    { href: "/", label: t("Accueil", "Home") },
    { href: "/explorer?type=live", label: "Lives" },
    { href: "/explorer?type=replay", label: "Replays" },
    { href: "/explorer?type=mix", label: "Mix" },
    { href: "/digger", label: "Digger" },
    { href: "/radio", label: t("Radio", "Radio") },
    { href: "/favoris", label: t("Mes favoris", "My favourites") },
    { href: "/suivis", label: t("Mes vendeurs", "My sellers") },
    { href: "/echanger", label: t("Échanger", "Swap") },
  ];

  return (
    <>
      {menu && (
        <div className="mbar-backdrop" onClick={() => setMenu(false)}>
          <div className="mbar-sheet" role="menu" onClick={(e) => e.stopPropagation()}>
            {links.map((l) => (
              <Link key={l.href} href={l.href} role="menuitem" onClick={() => setMenu(false)}>{l.label}</Link>
            ))}
          </div>
        </div>
      )}
      <nav className="mbar" aria-label={t("Navigation", "Navigation")}>
        {home ? (
          <Link href="/explorer" className="mbar-btn"><b aria-hidden>◎</b>{t("Explorer", "Explore")}</Link>
        ) : (
          <button type="button" className="mbar-btn" onClick={back}><b aria-hidden>‹</b>{t("Retour", "Back")}</button>
        )}
        {fav ? (
          <span className="mbar-btn"><FavoriteButton item={fav} variant="icon" className="mbar-fav" /><span className="mbar-lab">{t("Favori", "Favourite")}</span></span>
        ) : (
          <Link href="/digger" className={`mbar-btn${is("/digger") ? " on" : ""}`}><b aria-hidden>♪</b>Digger</Link>
        )}
        {home ? (
          <Link href="/favoris" className="mbar-btn"><b aria-hidden>♡</b>{t("Favoris", "Favourites")}</Link>
        ) : (
          <Link href="/explorer" className={`mbar-btn${is("/explorer") ? " on" : ""}`}><b aria-hidden>◎</b>{t("Explorer", "Explore")}</Link>
        )}
        <button type="button" className={`mbar-btn${menu ? " on" : ""}`} aria-expanded={menu} onClick={() => setMenu((v) => !v)}><b aria-hidden>☰</b>Menu</button>
      </nav>
    </>
  );
}
