/** Icônes de l'en-tête (trait, couleur du texte). */
const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, "aria-hidden": true } as const;

/** Bac à disques (Explorer). */
export function CrateIcon() {
  return (
    <svg {...base} strokeLinecap="round">
      <path d="M6 4h12M5 7h14" />
      <rect x="4" y="10" width="16" height="10" rx="2" />
      <ellipse cx="12" cy="15" rx="3.2" ry="2" />
    </svg>
  );
}

/** Petit bonhomme (Mon espace / Connexion). */
export function PersonIcon() {
  return (
    <svg {...base}>
      <circle cx="12" cy="8.5" r="4" />
      <path d="M4.5 20.5c1.2-4 4.2-6 7.5-6s6.3 2 7.5 6" />
    </svg>
  );
}

/** Cœur (Favoris). */
export function HeartIcon() {
  return (
    <svg {...base} strokeLinejoin="round">
      <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" />
    </svg>
  );
}

/** Bouclier (Admin). */
export function ShieldIcon() {
  return (
    <svg {...base} strokeLinejoin="round">
      <path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7 4.5v15l13-7.5z" />
    </svg>
  );
}
