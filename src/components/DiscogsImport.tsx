"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { useDiscogs } from "@/components/DiscogsConnect";

type Item = { releaseId: number; artist: string; title: string; label: string; year: number | null };

/**
 * Import depuis Discogs vers la bibliothèque Swapper. La liste est lue en direct ; seuls les disques que l'utilisateur coche
 * sont enregistrés (artiste, titre, label, numéro de disque), à son initiative.
 */
export default function DiscogsImport({ existing, onDone }: { existing: Set<number>; onDone: () => void }) {
  const t = useT();
  const { token, status } = useDiscogs();
  const [what, setWhat] = useState<"collection" | "wantlist">("collection");
  const [items, setItems] = useState<Item[]>([]);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<number | null>(null);

  const load = useCallback(async (w: "collection" | "wantlist", p: number) => {
    if (!token) return;
    setBusy(true); setErr(null);
    try {
      const r = await fetch(`/api/discogs/library?what=${w}&page=${p}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      if (!r.ok) throw new Error();
      const j = (await r.json()) as { items: Item[]; pages: number };
      setItems((cur) => (p === 1 ? j.items : [...cur, ...j.items]));
      setPage(p); setPages(j.pages);
      if (w === "wantlist") setPicked((cur) => new Set([...cur, ...j.items.filter((i) => !existing.has(i.releaseId)).map((i) => i.releaseId)]));
    } catch {
      setErr(t("Discogs ne répond pas pour le moment. Réessaie dans un instant.", "Discogs is not responding right now. Try again in a moment."));
    }
    setBusy(false);
  }, [token, existing, t]);

  useEffect(() => { setItems([]); setPicked(new Set()); setSaved(null); void load(what, 1); }, [what, load]);

  if (!status) return null;
  if (!status.connected) {
    return (
      <div className="bn-card">
        <strong>{t("Importer depuis Discogs", "Import from Discogs")}</strong>
        <p className="muted">{t("Connecte ton compte Discogs, puis choisis les disques à proposer. Plus besoin de tout saisir à la main.", "Connect your Discogs account, then pick the records to offer. No more typing everything by hand.")}</p>
        <Link href="/compte" className="btn">{t("Connecter Discogs", "Connect Discogs")}</Link>
      </div>
    );
  }
  const toggle = (id: number) => setPicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function save() {
    const sb = getSupabase();
    if (!sb || picked.size === 0) return;
    setBusy(true); setErr(null);
    const rows = items.filter((i) => picked.has(i.releaseId)).map((i) => ({ artist: i.artist || null, title: i.title || null, label: i.label || null, release_id: i.releaseId, status: what === "wantlist" ? "want" : "swap" }));
    const { error } = await sb.from("swap_records").insert(rows);
    setBusy(false);
    if (error) return setErr(error.message.includes("Limite") ? t("Limite de 400 disques atteinte : choisis-en moins.", "Limit of 400 records reached: pick fewer.") : t("Impossible d'enregistrer pour le moment.", "Could not save right now."));
    setSaved(rows.length); setPicked(new Set()); onDone();
  }

  return (
    <div className="bn-card import-panel">
      <strong>{t("Importer depuis Discogs", "Import from Discogs")}</strong>
      <div className="swap-modes" style={{ margin: "10px 0" }}>
        <button type="button" className={`chip${what === "collection" ? " is-selected" : ""}`} aria-pressed={what === "collection"} onClick={() => setWhat("collection")}>{t("Ma collection", "My collection")}</button>
        <button type="button" className={`chip${what === "wantlist" ? " is-selected" : ""}`} aria-pressed={what === "wantlist"} onClick={() => setWhat("wantlist")}>Wantlist</button>
      </div>
      <p className="hint">{what === "collection" ? t("Coche les disques que tu proposes : ils arrivent dans « À swapper ».", "Tick the records you offer: they go to “To swap”.") : t("Ta wantlist arrive dans « Je cherche » : elle sert à trouver des matchs.", "Your wantlist goes to “Wanted”: it is used to find matches.")}</p>
      <div className="import-list">
        {items.map((i) => {
          const dup = existing.has(i.releaseId);
          return (
            <label key={i.releaseId} className={`import-row${dup ? " is-dup" : ""}`}>
              <input type="checkbox" checked={picked.has(i.releaseId)} disabled={dup} onChange={() => toggle(i.releaseId)} />
              <span><strong>{i.title || i.artist}</strong><small>{[i.title ? i.artist : "", i.label, i.year].filter(Boolean).join(" · ")}{dup ? ` · ${t("déjà ajouté", "already added")}` : ""}</small></span>
            </label>
          );
        })}
        {!busy && items.length === 0 && !err && <p className="muted">{t("Rien à importer ici.", "Nothing to import here.")}</p>}
      </div>
      {page < pages && <button type="button" className="btn-ghost" disabled={busy} onClick={() => void load(what, page + 1)}>{t("Voir la suite", "Load more")}</button>}
      {err && <p className="error" role="alert">{err}</p>}
      {saved != null && <p className="hint" role="status">{saved} {t("disque(s) ajouté(s).", "record(s) added.")}</p>}
      <button type="button" className="btn import-go" disabled={busy || picked.size === 0} onClick={() => void save()}>
        {what === "wantlist" ? t("Ajouter à « Je cherche »", "Add to “Wanted”") : t("Ajouter à « À swapper »", "Add to “To swap”")} ({picked.size})
      </button>
    </div>
  );
}
