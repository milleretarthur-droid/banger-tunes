/** Jeu d'icônes commun (trait, couleur du texte) : remplace les emojis. Taille = celle du texte (1.15em), ou 24 px dans les barres. */
const p = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;

export function ExploreIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3" /></svg>;
}
export function DiggerIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></svg>;
}
export function RadioIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><rect x="3" y="8" width="18" height="12" rx="2" /><path d="M7 8l10-4M7 14h4" /><circle cx="16" cy="14" r="2" /></svg>;
}
export function SwapIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><path d="M4 8h14l-3-3M20 16H6l3 3" /></svg>;
}
export function MenuIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
}
export function BellIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><path d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4z" /><path d="M10 21h4" /></svg>;
}
export function FilterIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><path d="M4 6h16M7 12h10M10 18h4" /></svg>;
}
export function SearchIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>;
}
export function PinIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>;
}
export function HeartIcon({ on = false, className = "ic" }: { on?: boolean; className?: string }) {
  return <svg {...p} className={className} fill={on ? "currentColor" : "none"}><path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z" /></svg>;
}
export function BackIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><path d="M15 5l-7 7 7 7" /></svg>;
}

export function PencilIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" /></svg>;
}
export function TrashIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" /><path d="M9 7V4h6v3" /></svg>;
}

export function ArrowRightIcon({ className = "ic" }: { className?: string }) {
  return <svg {...p} className={className}><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></svg>;
}
