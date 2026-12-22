"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n";
import { useSiteFlags } from "@/components/SiteFlags";
import { DiggerIcon, RadioIcon, SwapIcon } from "@/components/Icons";

/** Liens directs de l'en-tête sur PC : Digger, Radio, Swapper (Explorer garde son menu). */
export default function NavMain() {
  const t = useT();
  const path = usePathname() || "/";
  const is = (p: string) => path === p || path.startsWith(p + "/");
  const { radio } = useSiteFlags();
  const items = [
    { href: "/digger", label: "Digger", icon: <DiggerIcon /> },
    { href: "/radio", label: t("Radio", "Radio"), icon: <RadioIcon /> },
    { href: "/echanger", label: "Swapper", icon: <SwapIcon /> },
  ].filter((i) => i.href !== "/radio" || radio);
  return (
    <span className="nav-main">
      {items.map((i) => (
        <Link key={i.href} href={i.href} className="nav-icon" aria-current={is(i.href) ? "page" : undefined}>{i.icon}<span>{i.label}</span></Link>
      ))}
    </span>
  );
}
