import { parseMixUrl } from "./mixes";

export type YoutubeInfo = { url: string; name: string; picture: string | null };

/**
 * Lecture publique d'un lien YouTube (oEmbed, aucune clé) : adresse « propre », titre et miniature.
 * La durée et les tags ne sont pas fournis sans clé API : ils restent à saisir.
 */
export async function getYoutubeInfo(input: string): Promise<YoutubeInfo | null> {
  const parsed = parseMixUrl(input);
  if (!parsed || parsed.platform !== "youtube") return null;
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(parsed.url)}`, { signal: AbortSignal.timeout(8000), headers: { Accept: "application/json" } });
  if (res.status === 400 || res.status === 401 || res.status === 404) return null; // vidéo introuvable ou intégration désactivée
  if (!res.ok) throw new Error("youtube");
  const j = (await res.json()) as { title?: unknown; thumbnail_url?: unknown };
  const name = typeof j.title === "string" ? j.title.trim().slice(0, 120) : "";
  const picture = typeof j.thumbnail_url === "string" && isYoutubeImage(j.thumbnail_url) ? j.thumbnail_url : null;
  return { url: parsed.url, name, picture };
}

function isYoutubeImage(value: string): boolean {
  try {
    const x = new URL(value);
    return x.protocol === "https:" && /(^|\.)(ytimg\.com|youtube\.com)$/.test(x.hostname);
  } catch {
    return false;
  }
}
