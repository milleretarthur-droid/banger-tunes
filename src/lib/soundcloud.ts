import { parseMixUrl } from "./mixes";

export type SoundcloudInfo = { url: string; name: string; picture: string | null };

const HOSTS = new Set(["on.soundcloud.com", "soundcloud.com", "www.soundcloud.com", "m.soundcloud.com"]);
const okHost = (u: URL) => u.protocol === "https:" && HOSTS.has(u.hostname);

/**
 * Lecture publique d'un lien SoundCloud (aucune clé) : suit les liens courts on.soundcloud.com (« Partager » de l'appli),
 * renvoie l'adresse complète du mix, son titre et sa cover. Seuls les domaines soundcloud.com sont contactés (aucune redirection ailleurs).
 */
export async function getSoundcloudInfo(input: string): Promise<SoundcloudInfo | null> {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (!okHost(u)) return null;
  for (let hop = 0; u.hostname === "on.soundcloud.com" && hop < 4; hop++) {
    const res = await fetch(u.toString(), { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "User-Agent": "Mozilla/5.0 (compatible; BangerTunes/1.0)" } });
    const loc = res.headers.get("location");
    if (!loc || res.status < 300 || res.status > 399) return null;
    try {
      u = new URL(loc, u);
    } catch {
      return null;
    }
    if (!okHost(u)) return null;
  }
  const parsed = parseMixUrl(`https://soundcloud.com${u.pathname}`);
  if (!parsed || parsed.platform !== "soundcloud") return null;
  const res = await fetch(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(parsed.url)}`, { signal: AbortSignal.timeout(8000), headers: { Accept: "application/json" } });
  if (!res.ok) return { url: parsed.url, name: "", picture: null };
  const j = (await res.json()) as { title?: unknown; author_name?: unknown; thumbnail_url?: unknown };
  let name = typeof j.title === "string" ? j.title.trim() : "";
  const author = typeof j.author_name === "string" ? j.author_name.trim() : "";
  if (author && name.toLowerCase().endsWith(` by ${author}`.toLowerCase())) name = name.slice(0, -(author.length + 4)).trim(); // « Titre by Artiste »
  const picture = typeof j.thumbnail_url === "string" && isSoundcloudImage(j.thumbnail_url) ? j.thumbnail_url : null;
  return { url: parsed.url, name: name.slice(0, 120), picture };
}

function isSoundcloudImage(value: string): boolean {
  try {
    const x = new URL(value);
    return x.protocol === "https:" && /(^|\.)(sndcdn\.com|soundcloud\.com)$/.test(x.hostname);
  } catch {
    return false;
  }
}
