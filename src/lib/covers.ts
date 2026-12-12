import { getSupabaseAdmin } from "./supabase-admin";
import { getPlayedRecords, normText } from "./records";

/**
 * Pochettes automatiques depuis MusicBrainz + Cover Art Archive (base libre, sans clé).
 * Règles MusicBrainz : 1 requête par seconde maximum, User-Agent identifiant le site.
 * On n'utilise aucune image Discogs : un lien Discogs sert seulement à retrouver le disque dans MusicBrainz.
 */
const MB = "https://musicbrainz.org/ws/2";
const CAA = "https://coverartarchive.org";
const UA = "BangerTunes/1.0 ( contact@banger-tunes.com )";

let lastMbCall = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function mb<T>(path: string): Promise<T | null> {
  const wait = lastMbCall + 1100 - Date.now();
  if (wait > 0) await sleep(wait);
  lastMbCall = Date.now();
  try {
    const res = await fetch(`${MB}${path}${path.includes("?") ? "&" : "?"}fmt=json`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 503) throw new Error("musicbrainz_rate_limited");
    return res.ok ? ((await res.json()) as T) : null;
  } catch (e) {
    if (e instanceof Error && e.message === "musicbrainz_rate_limited") throw e;
    return null;
  }
}

/** Vrai si Cover Art Archive a une image de face (il répond par une redirection vers l'image). */
async function hasFront(kind: "release" | "release-group", id: string): Promise<string | null> {
  const url = `${CAA}/${kind}/${id}/front-250`;
  try {
    const res = await fetch(url, { method: "HEAD", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(6000) });
    return res.status >= 300 && res.status < 400 ? url : null;
  } catch {
    return null;
  }
}

const UUID = /^[0-9a-f-]{36}$/;
const lucene = (v: string) => `"${v.replace(/[\\"]/g, " ").trim()}"`;
/** « Trouble (Satin Remix) » → « trouble » : une version remixée garde souvent la pochette du disque. */
const baseTitle = (v: string) => normText(v.replace(/\(.*?\)|\[.*?\]/g, " "));

// Selon les versions de l'API, la cible « groupe de sorties » s'appelle release_group ou release-group.
type Rel = { release?: { id?: string }; release_group?: { id?: string }; "release-group"?: { id?: string } };

/** 1. Le lien Discogs du disque, s'il est connu de MusicBrainz. */
async function viaDiscogsLink(discogsUrl: string | null): Promise<string | null> {
  if (!discogsUrl) return null;
  const m = /discogs\.com\/(?:[^/]+\/)?(release|master)\/(\d+)/.exec(discogsUrl);
  if (!m) return null;
  const resource = `https://www.discogs.com/${m[1]}/${m[2]}`;
  const data = await mb<{ relations?: Rel[] }>(`/url?resource=${encodeURIComponent(resource)}&inc=release-rels+release-group-rels`);
  for (const rel of data?.relations ?? []) {
    const r = rel.release?.id;
    if (r && UUID.test(r)) {
      const found = await hasFront("release", r);
      if (found) return found;
    }
    const g = rel.release_group?.id ?? rel["release-group"]?.id;
    if (g && UUID.test(g)) {
      const found = await hasFront("release-group", g);
      if (found) return found;
    }
  }
  return null;
}

type Recording = {
  score?: number;
  title?: string;
  "artist-credit"?: { name?: string; artist?: { name?: string } }[];
  releases?: { "release-group"?: { id?: string; "primary-type"?: string } }[];
};

const artistMatches = (credits: Recording["artist-credit"], artist: string) => {
  const want = normText(artist);
  const got = normText((credits ?? []).map((c) => c.name ?? c.artist?.name ?? "").join(" "));
  return Boolean(want) && (got.includes(want) || want.includes(got));
};

/** 2. Recherche du morceau par artiste + titre, puis pochette de son disque. */
async function viaSearch(artist: string, title: string): Promise<string | null> {
  const t = baseTitle(title) || normText(title);
  const data = await mb<{ recordings?: Recording[] }>(
    `/recording?limit=10&query=${encodeURIComponent(`recording:${lucene(title.replace(/\(.*?\)|\[.*?\]/g, " "))} AND artist:${lucene(artist)}`)}`,
  );
  const groups: string[] = [];
  for (const rec of data?.recordings ?? []) {
    if ((rec.score ?? 0) < 85 || baseTitle(rec.title ?? "") !== t || !artistMatches(rec["artist-credit"], artist)) continue;
    for (const rel of rec.releases ?? []) {
      const id = rel["release-group"]?.id;
      if (id && UUID.test(id) && !groups.includes(id)) groups.push(id);
    }
  }
  for (const id of groups.slice(0, 4)) {
    const found = await hasFront("release-group", id);
    if (found) return found;
  }
  return null;
}

const UNKNOWN = new Set(["", "unknown", "unknown artist", "various", "various artists", "artiste inconnu", "inconnu"]);

export async function findCover(artist: string, title: string, discogsUrl: string | null): Promise<{ url: string; source: string } | null> {
  const viaLink = await viaDiscogsLink(discogsUrl);
  if (viaLink) return { url: viaLink, source: "musicbrainz-discogs-link" };
  if (UNKNOWN.has(normText(artist)) || !normText(title)) return null;
  const viaText = await viaSearch(artist, title);
  return viaText ? { url: viaText, source: "musicbrainz-search" } : null;
}

/**
 * Cherche la pochette des disques joués qui n'en ont pas encore (et jamais cherchés), dans la limite de max disques
 * et du temps donné. Les disques vus le plus récemment passent en premier.
 */
export async function fillMissingCovers(max = 30, budgetMs = 45_000): Promise<{ checked: number; found: number; skipped?: string }> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { checked: 0, found: 0, skipped: "service_role manquante" };
  const started = Date.now();
  const sb = getSupabaseAdmin();
  const { data: done, error } = await sb.from("record_covers").select("key");
  if (error) return { checked: 0, found: 0, skipped: "table record_covers absente (lot54.sql)" };
  const seen = new Set((done ?? []).map((d) => d.key as string));
  const todo = (await getPlayedRecords())
    .filter((r) => !r.coverUrl && !seen.has(r.key))
    .sort((a, b) => b.plays - a.plays || b.lastPlayedAt.localeCompare(a.lastPlayedAt))
    .slice(0, max);
  let checked = 0;
  let found = 0;
  for (const r of todo) {
    if (Date.now() - started > budgetMs) break;
    let cover: Awaited<ReturnType<typeof findCover>>;
    try {
      cover = await findCover(r.artist, r.title, r.discogsUrl);
    } catch {
      break; // MusicBrainz demande de ralentir : on reprendra plus tard.
    }
    await sb.from("record_covers").upsert({
      key: r.key, artist: r.artist.slice(0, 300), title: r.title.slice(0, 300),
      cover_url: cover?.url ?? null, source: cover?.source ?? null, checked_at: new Date().toISOString(),
    });
    checked++;
    if (cover) found++;
  }
  return { checked, found };
}

let running = false;
let lastRun = 0;

/** Après l'affichage d'une page : cherche quelques pochettes manquantes, sans jamais lancer deux recherches à la fois. */
export async function fillSomeCoversInBackground(): Promise<void> {
  if (running || Date.now() - lastRun < 60_000) return;
  running = true;
  lastRun = Date.now();
  try {
    await fillMissingCovers(4, 12_000);
  } catch {
    /* sans incidence sur la page */
  } finally {
    running = false;
  }
}
