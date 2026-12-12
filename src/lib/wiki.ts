/**
 * Présentation d'un artiste ou d'un album trouvée sur Wikipédia (texte libre CC BY-SA, lien vers la page d'origine).
 * Aucune image. Une page n'est gardée que si son résumé parle bien de musique et nomme l'artiste : sinon on ne montre rien.
 */
export type About = { title: string; extract: string; url: string; lang: "fr" | "en" };

const BASE = (lang: string) => process.env.WIKI_API_BASE ?? `https://${lang}.wikipedia.org`;
const MUSIC = /(music|musician|singer|band|dj\b|producer|composer|rapper|album|\bep\b|single|record label|musicien|chanteu|groupe|producteur|compositeur|rappeu|disque|maxi)/i;

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, "")}…`);

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "BangerTunes/1.0 (https://banger-tunes.com)" }, signal: AbortSignal.timeout(4000), next: { revalidate: 86400 } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

async function find(lang: "fr" | "en", query: string, must: string): Promise<About | null> {
  const s = await getJson<{ query?: { search?: { title: string }[] } }>(`${BASE(lang)}/w/api.php?action=query&list=search&srlimit=3&format=json&srsearch=${encodeURIComponent(query)}`);
  for (const hit of s?.query?.search ?? []) {
    const p = await getJson<{ type?: string; title?: string; extract?: string; content_urls?: { desktop?: { page?: string } } }>(`${BASE(lang)}/api/rest_v1/page/summary/${encodeURIComponent(hit.title.replace(/ /g, "_"))}`);
    const ex = p?.extract?.trim();
    if (!p || p.type !== "standard" || !ex || !MUSIC.test(ex) || !norm(`${p.title} ${ex}`).includes(must)) continue;
    const url = p.content_urls?.desktop?.page;
    if (url?.startsWith("https://") || url?.startsWith("http://")) return { title: p.title ?? hit.title, extract: cut(ex, 600), url, lang };
  }
  return null;
}

async function firstOf(langs: ("fr" | "en")[], query: (l: "fr" | "en") => string, must: string) {
  for (const l of langs) {
    const a = await find(l, query(l), must);
    if (a) return a;
  }
  return null;
}

export async function getAbout(artist: string, album: string, lang: "fr" | "en") {
  const langs: ("fr" | "en")[] = lang === "fr" ? ["fr", "en"] : ["en", "fr"];
  const must = norm(artist);
  if (!must) return { artist: null, album: null };
  const [a, b] = await Promise.all([
    firstOf(langs, (l) => `${artist} ${l === "fr" ? "musicien groupe DJ" : "musician band DJ"}`, must),
    album ? firstOf(langs, () => `${album} ${artist} album`, must) : null,
  ]);
  return { artist: a, album: b && b.url !== a?.url ? b : null };
}
