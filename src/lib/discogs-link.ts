import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { unseal, userGet } from "@/lib/discogs-oauth";

export type Link = { username: string; token: string; secret: string };

/** Jetons Discogs de l'utilisateur (déchiffrés), ou null s'il n'est pas connecté. */
export async function getLink(userId: string): Promise<Link | null> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const { data } = await getSupabaseAdmin().from("discogs_links").select("discogs_username,access_token,access_secret").eq("user_id", userId).maybeSingle();
  if (!data?.access_token || !data.access_secret || !data.discogs_username) return null;
  const token = unseal(data.access_token), secret = unseal(data.access_secret);
  return token && secret ? { username: data.discogs_username, token, secret } : null;
}

export type LibItem = { releaseId: number; artist: string; title: string; label: string; year: number | null };
type Basic = { id: number; title?: string; year?: number; artists?: { name?: string }[]; labels?: { name?: string }[] };
type Page = { pagination?: { pages?: number }; releases?: { basic_information?: Basic }[]; wants?: { basic_information?: Basic }[] };

const clean = (s?: string) => (s ?? "").replace(/\s\(\d+\)$/, "").trim();

/** Une page de la collection ou de la wantlist, lue en direct (rien n'est conservé). */
export async function libraryPage(l: Link, what: "collection" | "wantlist", page: number): Promise<{ items: LibItem[]; pages: number }> {
  const u = encodeURIComponent(l.username);
  const path = what === "collection" ? `/users/${u}/collection/folders/0/releases?per_page=100&page=${page}` : `/users/${u}/wants?per_page=100&page=${page}`;
  const d = await userGet<Page>(path, l.token, l.secret);
  const rows = (what === "collection" ? d.releases : d.wants) ?? [];
  const items = rows.flatMap((r) => {
    const b = r.basic_information;
    return b?.id ? [{ releaseId: b.id, artist: clean(b.artists?.[0]?.name), title: (b.title ?? "").trim(), label: clean(b.labels?.[0]?.name), year: b.year || null }] : [];
  });
  return { items, pages: d.pagination?.pages ?? 1 };
}
