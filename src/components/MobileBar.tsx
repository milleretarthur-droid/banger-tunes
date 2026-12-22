"use client";

import { useSiteFlags } from "@/components/SiteFlags";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/useSession";
import LangSwitch from "./LangSwitch";
import { DiggerIcon, ExploreIcon, MenuIcon, RadioIcon, SwapIcon } from "./Icons";
import type { FavInput } from "./FavoritesProvider";

/** Conservé pour les pages qui appelaient « Favori dans la barre du bas » : la barre est maintenant la même partout, le ♡ vit dans la page. */
const BarCtx = createContext<(item: FavInput | null) => void>(() => {});
export const useBarFav = () => useContext(BarCtx);

export function MobileBarProvider({ children }: { children: ReactNode }) {
  const set = useCallback((_item: FavInput | null) => {}, []);
  return (
    <BarCtx.Provider value={set}>
      {children}
      <MobileBar />
    </BarCtx.Provider>
  );
}

const HIDDEN = ["/regie", "/admin", "/connexion"];

/** Barre du bas sur mobile : cinq onglets identiques sur toutes les pages (Explorer, Digger, Radio, Swapper, Menu). */
function MobileBar() {
  const t = useT();
  const path = usePathname() || "/";
  const { session } = useSession();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    document.body.classList.toggle("has-mbar", !HIDDEN.some((p) => path.startsWith(p)));
    return () => document.body.classList.remove("has-mbar");
  }, [path]);
  if (HIDDEN.some((p) => path.startsWith(p))) return null;

  const { radio } = useSiteFlags();
  const is = (p: string) => path === p || path.startsWith(p + "/");
  const tabs = [
    { href: "/explorer", label: t("Explorer", "Explore"), on: is("/explorer") || is("/lives") || is("/live") || is("/mixes") || is("/mix") || is("/dj"), icon: <ExploreIcon className="mbar-ic" /> },
    { href: "/digger", label: "Digger", on: is("/digger"), icon: <DiggerIcon className="mbar-ic" /> },
    { href: "/radio", label: "Radio", on: is("/radio"), icon: <RadioIcon className="mbar-ic" /> },
    { href: "/echanger", label: "Swapper", on: is("/echanger"), icon: <SwapIcon className="mbar-ic" /> },
  ].filter((x) => x.href !== "/radio" || radio);
  const links: { href: string; label: string }[] = [
    { href: "/", label: t("Accueil", "Home") },
    { href: "/favoris", label: t("Mes favoris", "My favourites") },
    { href: session ? "/compte" : "/connexion", label: session ? t("Mon compte", "My account") : t("Connexion", "Log in") },
    { href: "/aide", label: t("Aide", "Help") },
  ];

  return (
    <>
      {menu && (
        <div className="mbar-backdrop" onClick={() => setMenu(false)}>
          <div className="mbar-sheet" role="menu" onClick={(e) => e.stopPropagation()}>
            {links.map((l) => (
              <Link key={l.href} href={l.href} role="menuitem" onClick={() => setMenu(false)}>{l.label}</Link>
            ))}
            <div className="mbar-lang"><span>{t("Langue", "Language")}</span><LangSwitch /></div>
          </div>
        </div>
      )}
      <nav className="mbar" aria-label={t("Navigation", "Navigation")}>
        {tabs.map((x) => (
          <Link key={x.href} href={x.href} className={`mbar-btn${x.on ? " on" : ""}`} aria-current={x.on ? "page" : undefined}>{x.icon}<span className="mbar-lab">{x.label}</span></Link>
        ))}
        <button type="button" className={`mbar-btn${menu ? " on" : ""}`} aria-expanded={menu} onClick={() => setMenu((v) => !v)}><MenuIcon className="mbar-ic" /><span className="mbar-lab">Menu</span></button>
      </nav>
    </>
  );
}
