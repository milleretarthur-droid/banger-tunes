import { parseMixUrl } from "./mixes";

export type MixcloudInfo = { name: string; duration_minutes: number | null; tags: string[] };

/** Lecture publique d'un mix Mixcloud (aucune clé, aucun fichier audio, aucune image : titre, durée et tags seulement). */
export async function getMixcloudInfo(input: string): Promise<MixcloudInfo | null> {
  const parsed = parseMixUrl(input);
  if (!parsed || parsed.platform !== "mixcloud") return null;
  const path = new URL(parsed.url).pathname; // /utilisateur/nom-du-mix/
  const base = process.env.MIXCLOUD_API_BASE || "https://api.mixcloud.com";
  const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(8000), headers: { Accept: "application/json" } });
  if (!res.ok) return null;
  const j = (await res.json()) as { name?: unknown; audio_length?: unknown; tags?: unknown };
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
  return { name, duration_minutes: duration, tags };
}
