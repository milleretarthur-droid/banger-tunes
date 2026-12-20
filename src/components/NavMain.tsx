"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n";

/** Liens directs de l'en-tête sur PC : Digger, Radio, Swapper (Explorer garde son menu). */
export default function NavMain() {
  const t = useT();
  const path = usePathname() || "/";
  const is = (p: string) => path === p || path.startsWith(p + "/");
  const items = [
    { href: "/digger", label: "Digger" },
    { href: "/radio", label: t("Radio", "Radio") },
    { href: "/echanger", label: "Swapper" },
  ];
  return (
    <span className="nav-main">
      {items.map((i) => (
        <Link key={i.href} href={i.href} className={`nav-main-link${is(i.href) ? " on" : ""}`} aria-current={is(i.href) ? "page" : undefined}>{i.label}</Link>
      ))}
    </span>
  );
}
