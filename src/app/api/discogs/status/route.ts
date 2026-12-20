import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { unseal, userGet } from "@/lib/discogs-oauth";

export const runtime = "nodejs";

type Counts = { collection: number | null; wantlist: number | null; forSale: number | null };

/** État de la liaison + effectifs lus en direct sur Discogs (rien n'est conservé). */
export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ connected: false });
  const { data: row } = await getSupabaseAdmin().from("discogs_links").select("discogs_username,access_token,access_secret").eq("user_id", user.id).maybeSingle();
  if (!row?.access_token || !row.access_secret || !row.discogs_username) return NextResponse.json({ connected: false });
  const tok = unseal(row.access_token), sec = unseal(row.access_secret);
  const name = encodeURIComponent(row.discogs_username);
  const counts: Counts = { collection: null, wantlist: null, forSale: null };
  if (tok && sec) {
    const [c, w, s] = await Promise.allSettled([
      userGet<{ folders?: { id: number; count: number }[] }>(`/users/${name}/collection/folders`, tok, sec),
      userGet<{ pagination?: { items?: number } }>(`/users/${name}/wants?per_page=1`, tok, sec),
      userGet<{ pagination?: { items?: number } }>(`/users/${name}/inventory?per_page=1&status=For%20Sale`, tok, sec),
    ]);
    if (c.status === "fulfilled") counts.collection = c.value.folders?.find((f) => f.id === 0)?.count ?? null;
    if (w.status === "fulfilled") counts.wantlist = w.value.pagination?.items ?? null;
    if (s.status === "fulfilled") counts.forSale = s.value.pagination?.items ?? null;
  }
  return NextResponse.json({ connected: true, username: row.discogs_username, ...counts });
}
