import { parseMixUrl } from "./mixes";

export type MixcloudInfo = { name: string; duration_minutes: number | null; tags: string[]; picture: string | null };

/** Lecture publique d'un mix Mixcloud (aucune clé, aucun fichier audio) : titre, durée, tags et cover du mix (adresse seulement, l'image reste chez Mixcloud). */
export async function getMixcloudInfo(input: string): Promise<MixcloudInfo | null> {
  const parsed = parseMixUrl(input);
  if (!parsed || parsed.platform !== "mixcloud") return null;
  const path = new URL(parsed.url).pathname; // /utilisateur/nom-du-mix/
  const base = process.env.MIXCLOUD_API_BASE || "https://api.mixcloud.com";
  const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(8000), headers: { Accept: "application/json" } });
  if (!res.ok) return null;
  const j = (await res.json()) as { name?: unknown; audio_length?: unknown; tags?: unknown; pictures?: Record<string, unknown> };
  const name = typeof j.name === "string" ? j.name.trim().slice(0, 120) : "";
  if (!name) return null;
  const secs = typeof j.audio_length === "number" && j.audio_length > 0 ? j.audio_length : 0;
  const duration = secs ? Math.min(1440, Math.max(1, Math.round(secs / 60))) : null;
  const tags = Array.isArray(j.tags)
    ? j.tags
        .map((t) => (t && typeof t === "object" && typeof (t as { name?: unknown }).name === "string" ? (t as { name: string }).name.trim() : ""))
        .filter((t) => t && t.length <= 40)
        .slice(0, 5)
    : [];
  const pics = j.pictures && typeof j.pictures === "object" ? j.pictures : {};
  const picture = ["extra_large", "large", "medium_mobile", "medium"].map((k) => pics[k]).find((v) => typeof v === "string" && isMixcloudImage(v)) as string | undefined;
  return { name, duration_minutes: duration, tags, picture: picture ?? null };
}

/** Seules les images hébergées par Mixcloud (https) sont reprises. */
function isMixcloudImage(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && /(^|\.)(mixcloud\.com|mixcloud-images\.com)$/.test(u.hostname);
  } catch {
    return false;
  }
}
