"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavMenuItem = { href: string; label: string; hint?: string; onClick?: () => void };

/** Bouton de l'en-tête qui ouvre un petit menu (clic, clavier : Échap ferme, un clic ailleurs ferme). */
export default function NavMenu({ icon, label, items, className = "", extra }: { icon: ReactNode; label: string; items: NavMenuItem[]; className?: string; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const path = usePathname();

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="nav-menu" ref={box}>
      <button type="button" className={`nav-icon nav-menu-btn ${className}`.trim()} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {icon}
        <span>{label} <i aria-hidden className="nav-caret">▾</i></span>
      </button>
      {open && (
        <div className="nav-menu-panel" role="menu">
          {items.map((it) => (
            <Link key={it.href + it.label} href={it.href} role="menuitem" className="nav-menu-item" onClick={() => { it.onClick?.(); setOpen(false); }}>
              <strong>{it.label}</strong>
              {it.hint && <span>{it.hint}</span>}
            </Link>
          ))}
          {extra}
        </div>
      )}
    </div>
  );
}
