import { cache } from "react";
import { getSupabase } from "./supabase";
import { safeHttpsUrl } from "./urls";
import { safeImageUrl } from "./images";
import { youtubeEmbedUrl } from "./youtube";
import { mixEmbedUrl } from "./mixes";
import type { PlayerSource } from "@/components/GlobalPlayer";

/** Un passage du disque : dans un live (replay compris) ou dans un mix. */
export type RecordPlay = { kind: "live" | "mix"; id: string; href: string; title: string; status: string; djName: string; djSlug: string; playedAt: string;
  /** Où écouter ce passage (plateforme, lien, seconde de départ), quand c'est possible. */
  media?: { platform: "youtube" | "mixcloud" | "soundcloud"; url: string; start: number } | null };

/** Un disque (même artiste + même titre), tous lives confondus. */
export type PlayedRecord = {
  key: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  discogsUrl: string | null;
  /** Nombre de lives différents où il a été joué. */
  plays: number;
  lastPlayedAt: string;
  appearances: RecordPlay[];
};

/** « Daft Punk » et « daft  punk » (ou « Café » / « Cafe ») désignent le même disque. */
function norm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Texte normalisé (sans accents, minuscules, ponctuation retirée). */
export const normText = (value: string) => norm(value);

export function recordKey(artist: string, title: string): string {
  return `${norm(artist)}~${norm(title)}`.replace(/ /g, "-");
}

type LiveRow = {
  live_id: string; title: string; artist: string; cover_url: string | null; discogs_url: string | null; played_at: string;
  live: { id: string; title: string; status: string; youtube_url: string | null; started_at: string | null; replay_offset: number | null; dj: { name: string; slug: string; suspended: boolean } | null } | null;
};
type MixRow = {
  start_seconds: number | null;
  mix_id: string; title: string; artist: string; cover_url: string | null; discogs_url: string | null;
  mix: { id: string; slug: string; title: string; created_at: string; platform: "youtube" | "mixcloud" | "soundcloud"; url: string; dj: { name: string; slug: string; suspended: boolean } | null } | null;
};

/**
 * Tous les disques réellement passés (en live avec played_at renseigné, ou présents dans un mix), regroupés par artiste + titre.
 * Les créateurs suspendus sont exclus. Un mix compte à sa date de publication.
 */
export const getPlayedRecords = cache(async (): Promise<PlayedRecord[]> => {
  const sb = getSupabase();
  if (!sb) return [];
  const [liveRes, mixRes, coverRes] = await Promise.all([
    sb
      .from("tracklist")
      .select("live_id,title,artist,cover_url,discogs_url,played_at,live:lives(id,title,status,youtube_url,started_at,replay_offset,dj:djs(name,slug,suspended))")
      .not("played_at", "is", null)
      .order("played_at", { ascending: false })
      .limit(5000),
    sb.from("mix_tracks").select("mix_id,title,artist,start_seconds,cover_url,discogs_url,mix:mixes(id,slug,title,created_at,platform,url,dj:djs(name,slug,suspended))").limit(5000),
    // Pochettes trouvées automatiquement (lot 54). Avant ce SQL, la table n'existe pas : on s'en passe.
    sb.from("record_covers").select("key,cover_url").not("cover_url", "is", null).limit(10000),
  ]);
  const autoCovers = new Map<string, string>();
  if (!coverRes.error) for (const c of (coverRes.data ?? []) as { key: string; cover_url: string }[]) autoCovers.set(c.key, c.cover_url);
  if (liveRes.error) console.error("getPlayedRecords", liveRes.error.message);
  // Avant le SQL du lot 18, la table des mixes n'existe pas : on ignore simplement les mixes.
  const mixRows = mixRes.error ? [] : ((mixRes.data ?? []) as unknown as MixRow[]);

  const plays: { r: { title: string; artist: string; cover_url: string | null; discogs_url: string | null }; play: RecordPlay }[] = [];
  for (const r of (liveRes.data ?? []) as unknown as LiveRow[]) {
    if (!r.live || !r.live.dj || r.live.dj.suspended) continue;
    // Seconde de la vidéo où le disque a été lancé (heure de passage − heure de démarrage + décalage), 5 s avant.
    let media: RecordPlay["media"] = null;
    if (r.live.youtube_url && youtubeEmbedUrl(r.live.youtube_url) && r.live.started_at) {
      const secs = (new Date(r.played_at).getTime() - new Date(r.live.started_at).getTime()) / 1000 + (r.live.replay_offset ?? 0);
      if (Number.isFinite(secs)) media = { platform: "youtube", url: r.live.youtube_url, start: Math.max(0, Math.round(secs) - 5) };
    }
    plays.push({ r, play: { kind: "live", id: r.live.id, href: `/live/${r.live.id}`, title: r.live.title, status: r.live.status, djName: r.live.dj.name, djSlug: r.live.dj.slug, playedAt: r.played_at, media } });
  }
  for (const r of mixRows) {
    if (!r.mix || !r.mix.dj || r.mix.dj.suspended) continue;
    const media: RecordPlay["media"] = r.start_seconds != null && mixEmbedUrl(r.mix.platform, r.mix.url) ? { platform: r.mix.platform, url: r.mix.url, start: r.start_seconds } : null;
    plays.push({ r, play: { kind: "mix", id: r.mix.id, href: `/mix/${r.mix.slug}`, title: r.mix.title, status: "mix", djName: r.mix.dj.name, djSlug: r.mix.dj.slug, playedAt: r.mix.created_at, media } });
  }

  const map = new Map<string, PlayedRecord>();
  for (const { r, play } of plays) {
    const key = recordKey(r.artist, r.title);
    if (key === "~") continue;
    const cur = map.get(key);
    if (!cur) {
      map.set(key, {
        key, title: r.title, artist: r.artist, coverUrl: safeImageUrl(r.cover_url), discogsUrl: safeHttpsUrl(r.discogs_url),
        plays: 1, lastPlayedAt: play.playedAt, appearances: [play],
      });
      continue;
    }
    cur.coverUrl ??= safeImageUrl(r.cover_url);
    cur.discogsUrl ??= safeHttpsUrl(r.discogs_url);
    if (play.playedAt > cur.lastPlayedAt) cur.lastPlayedAt = play.playedAt;
    // Un disque rejoué dans le même live ou le même mix ne compte qu'une fois.
    // Le même disque dans un live puis dans un mix : on garde l'écoute possible si la première version n'en avait pas.
    const same = cur.appearances.find((a) => a.kind === play.kind && a.id === play.id);
    if (same && !same.media && play.media) same.media = play.media;
    if (!same) {
      cur.appearances.push(play);
      cur.plays++;
    }
  }
  const all = [...map.values()];
  for (const r of all) r.coverUrl ??= safeImageUrl(autoCovers.get(r.key));
  return all;
});

export function topPlayed(records: PlayedRecord[], n = 20): PlayedRecord[] {
  return [...records].sort((a, b) => b.plays - a.plays || b.lastPlayedAt.localeCompare(a.lastPlayedAt)).slice(0, n);
}

export function recentlyPlayed(records: PlayedRecord[], n = 20): PlayedRecord[] {
  return [...records].sort((a, b) => b.lastPlayedAt.localeCompare(a.lastPlayedAt)).slice(0, n);
}


/** Le passage à écouter depuis l'accueil : le plus récent qui a un lien et une seconde de départ. */
export function playableSource(r: PlayedRecord): { source: PlayerSource; start: number } | null {
  const a = [...r.appearances].filter((x) => x.media).sort((x, y) => y.playedAt.localeCompare(x.playedAt))[0];
  if (!a || !a.media) return null;
  return {
    source: { key: `${a.kind}:${a.id}`, kind: a.kind, platform: a.media.platform, url: a.media.url, title: a.title, subtitle: a.djName, href: a.href },
    start: a.media.start,
  };
}
