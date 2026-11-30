// Partie sans dépendance serveur : utilisable aussi dans le navigateur.

/** Accepte « zipomax » ou un lien du type https://www.discogs.com/seller/zipomax/profile. */
export function parseSellerUsername(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  if (/^[A-Za-z0-9._-]{1,40}$/.test(v)) return v;
  try {
    const u = new URL(v);
    if (!/(^|\.)discogs\.com$/.test(u.hostname)) return null;
    const m = /\/(?:seller|user)\/([A-Za-z0-9._-]{1,40})(?:\/|$)/.exec(u.pathname);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

/**
 * Valide la saisie du bac Discogs dans un profil : un nom de vendeur ou un lien Discogs devient l'adresse
 * canonique de sa page vendeur ; un autre lien https (boutique en ligne) est gardé tel quel.
 */
export function normalizeCrateInput(raw: string): { url: string | null } | { error: true } {
  const v = raw.trim();
  if (!v) return { url: null };
  const username = parseSellerUsername(v);
  if (username) return { url: `https://www.discogs.com/seller/${username}/profile` };
  try {
    const u = new URL(v);
    if (u.protocol === "https:") return { url: u.toString().slice(0, 300) };
  } catch {
    /* saisie invalide */
  }
  return { error: true };
}
