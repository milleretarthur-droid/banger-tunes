export type SwapStatus = "swap" | "keep" | "want" | "done";
export type SwapProfile = { user_id: string; display_name: string; city: string | null; lat: number | null; lng: number | null; meet_local: boolean; ship_europe: boolean };
export type SwapRecord = { id: string; user_id: string; artist: string | null; title: string | null; label: string | null; condition: string | null; value_eur: number | null; release_id: number | null; video_id: string | null; status: SwapStatus };
export type SwapProposal = { id: string; from_user: string; to_user: string; handover: "hand" | "ship"; status: "pending" | "accepted" | "declined" | "cancelled" | "done"; created_at: string; updated_at: string };

export const REC_COLS = "id,user_id,artist,title,label,condition,value_eur,release_id,video_id,status";

/** Distance à vol d'oiseau en km entre deux villes. */
export function distanceKm(a: { lat: number | null; lng: number | null }, b: { lat: number | null; lng: number | null }): number | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

/** Clé de rapprochement artiste + titre (sans accents ni ponctuation). */
export function recKey(r: { artist: string | null; title: string | null }): string {
  return `${r.artist ?? ""}|${r.title ?? ""}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9|]+/g, " ").trim();
}

/** Nom affiché d'un disque : le titre s'il y en a un, sinon l'artiste (un disque peut contenir plusieurs morceaux). */
export const recName = (r: { artist: string | null; title: string | null }) => r.title?.trim() || r.artist?.trim() || "—";
/** Ligne secondaire : l'artiste quand le titre est affiché à la place. */
export const recSub = (r: { artist: string | null; title: string | null }) => (r.title?.trim() ? r.artist?.trim() ?? "" : "");

/** Numéro d'annonce vendeur depuis un lien Discogs (…/sell/item/123 ou …/shop/item/123). */
export function parseListingId(input: string): number | null {
  const m = /discogs\.com\/(?:[a-z]{2}\/)?(?:sell|shop)\/item\/(\d{1,12})/i.exec(input.trim());
  return m ? Number(m[1]) : null;
}

/** Numéro de disque depuis un lien Discogs (…/release/123-Titre) ou un simple nombre. */
export function parseReleaseId(input: string): number | null {
  const v = input.trim();
  if (!v) return null;
  if (/^\d{1,10}$/.test(v)) return Number(v);
  const m = /discogs\.com\/(?:[a-z]{2}\/)?(?:release|master)\/(\d{1,10})/i.exec(v);
  return m ? Number(m[1]) : null;
}

/** Identifiant YouTube depuis un lien ou l'identifiant seul. */
export function parseYoutubeId(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  if (/^[A-Za-z0-9_-]{6,20}$/.test(v) && !v.includes(".")) return v;
  try {
    const u = new URL(v);
    if (u.hostname === "youtu.be") return /^[A-Za-z0-9_-]{6,20}$/.test(u.pathname.slice(1)) ? u.pathname.slice(1) : null;
    if (/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) {
      const id = u.searchParams.get("v") ?? /\/embed\/([A-Za-z0-9_-]{6,20})/.exec(u.pathname)?.[1] ?? null;
      return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
    }
  } catch {
    /* pas un lien */
  }
  return null;
}

export const eur = (n: number | null | undefined) => (n == null ? "—" : `${Number.isInteger(n) ? n : n.toFixed(2)} €`);
