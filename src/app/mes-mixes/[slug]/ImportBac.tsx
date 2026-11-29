"use client";

import { useMemo, useState } from "react";
import { parseSellerUsername } from "@/lib/discogs-url";
import { useT } from "@/lib/i18n";

/** Disque d'un bac Discogs : texte, prix et lien uniquement (jamais d'image Discogs). */
export type BacRecord = { listingId: number; artist: string; title: string; price: number | null; currency: string; url: string };

const MAX_PAGES = 10; // 1 000 disques au plus par chargement

const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Import du bac d'un vendeur Discogs : on coche tout ou une sélection, puis on l'ajoute au mix. */
export default function ImportBac({
  defaultSeller,
  alreadyAdded,
  onImport,
}: {
  defaultSeller: string;
  alreadyAdded: Set<string>;
  onImport: (records: BacRecord[]) => Promise<void>;
}) {
  const t = useT();
  const [seller, setSeller] = useState(defaultSeller);
  const [items, setItems] = useState<BacRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  const errorText: Record<string, string> = {
    not_configured: t("L'import n'est pas encore activé sur ce site (clés Discogs manquantes).", "Import is not enabled on this site yet (Discogs keys missing)."),
    not_found: t("Vendeur introuvable, ou inventaire privé ou vide.", "Seller not found, or inventory private or empty."),
    rate_limited: t("Trop de demandes pour le moment. Réessaie dans une minute.", "Too many requests right now. Try again in a minute."),
    unavailable: t("Discogs ne répond pas pour le moment. Réessaie dans un instant.", "Discogs is not responding right now. Try again shortly."),
  };

  async function load() {
    const username = parseSellerUsername(seller);
    if (!username) return setError(t("Écris ton nom de vendeur Discogs ou colle l'adresse de ta page vendeur.", "Enter your Discogs seller name or paste your seller page address."));
    setError(null);
    setLoading(true);
    setItems([]);
    setPicked(new Set());
    const all: BacRecord[] = [];
    try {
      let pages = 1;
      for (let page = 1; page <= Math.min(pages, MAX_PAGES); page++) {
        setProgress(`${page} / ${Math.min(pages, MAX_PAGES)}`);
        const res = await fetch(`/api/discogs/inventory?username=${encodeURIComponent(username)}&page=${page}`);
        const data = (await res.json().catch(() => null)) as { error?: string; pages?: number; total?: number; items?: BacRecord[] } | null;
        if (!res.ok || !data?.items) {
          setError(errorText[data?.error ?? "unavailable"] ?? errorText.unavailable);
          break;
        }
        pages = data.pages ?? 1;
        setTotal(data.total ?? 0);
        for (const it of data.items) all.push({ listingId: it.listingId, artist: it.artist, title: it.title, price: it.price, currency: it.currency, url: it.url });
        setItems([...all]);
      }
    } catch {
      setError(errorText.unavailable);
    } finally {
      setLoading(false);
      setProgress("");
    }
  }

  const visible = useMemo(() => {
    const needle = norm(q.trim());
    return needle ? items.filter((r) => norm(`${r.artist} ${r.title}`).includes(needle)) : items;
  }, [items, q]);

  const selectable = (r: BacRecord) => !alreadyAdded.has(r.url);
  const toggle = (r: BacRecord) => {
    if (!selectable(r)) return;
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(r.listingId)) n.delete(r.listingId);
      else n.add(r.listingId);
      return n;
    });
  };

  async function add() {
    const chosen = items.filter((r) => picked.has(r.listingId) && selectable(r));
    if (chosen.length === 0) return;
    setBusy(true);
    try {
      await onImport(chosen);
      setPicked(new Set());
    } finally {
      setBusy(false);
    }
  }

  const money = (r: BacRecord) => (r.price != null ? `${r.price.toFixed(2).replace(".", ",")} ${r.currency === "EUR" ? "€" : r.currency}` : "");

  return (
    <div className="import-bac">
      <h3 className="display" style={{ fontSize: 22 }}>{t("Importer depuis mon bac Discogs", "Import from my Discogs crate")}</h3>
      <p className="hint">
        {t(
          "Coche tout ton bac ou seulement quelques disques : titre, artiste, prix et lien d'achat sont ajoutés. Aucune image Discogs n'est reprise. Les prix sont ceux d'aujourd'hui : mets le disque en « Vendu » quand il part.",
          "Tick your whole crate or just a few records: title, artist, price and purchase link are added. No Discogs image is used. Prices are today's: mark a record as “Sold” when it goes.",
        )}
      </p>
      <div className="control-meta" style={{ marginTop: 8 }}>
        <input
          className="admin-search"
          style={{ minWidth: 220, flex: 1 }}
          value={seller}
          onChange={(e) => setSeller(e.target.value)}
          placeholder={t("Nom de vendeur Discogs", "Discogs seller name")}
          aria-label={t("Nom de vendeur Discogs", "Discogs seller name")}
        />
        <button className="btn" type="button" onClick={() => void load()} disabled={loading}>
          {loading ? `${t("Chargement", "Loading")} ${progress}…` : t("Charger mon bac", "Load my crate")}
        </button>
      </div>
      {error && <p className="error">{error}</p>}

      {items.length > 0 && (
        <>
          <p className="hint" style={{ marginTop: 12 }}>
            {items.length} {t("disques chargés", "records loaded")}
            {total > items.length ? ` ${t("sur", "of")} ${total}` : ""}
            {total > MAX_PAGES * 100 ? ` · ${t(`les ${MAX_PAGES * 100} plus récents`, `the ${MAX_PAGES * 100} most recent`)}` : ""}
          </p>
          <div className="control-meta" style={{ marginTop: 6 }}>
            <input className="admin-search" style={{ flex: 1, minWidth: 160 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Filtrer par artiste ou titre", "Filter by artist or title")} />
            <button className="btn-ghost" type="button" onClick={() => setPicked((p) => new Set([...p, ...visible.filter(selectable).map((r) => r.listingId)]))}>
              {t("Tout cocher", "Tick all")} ({visible.filter(selectable).length})
            </button>
            <button className="btn-ghost" type="button" onClick={() => setPicked(new Set())}>{t("Tout décocher", "Untick all")}</button>
          </div>
          <div className="import-list">
            {visible.map((r) => {
              const added = !selectable(r);
              return (
                <label key={r.listingId} className={`import-row${added ? " is-added" : ""}`}>
                  <input type="checkbox" checked={added || picked.has(r.listingId)} disabled={added} onChange={() => toggle(r)} />
                  <span>
                    <strong>{r.artist}</strong>
                    <small>{r.title}{added ? ` · ${t("déjà dans le mix", "already in the mix")}` : ""}</small>
                  </span>
                  <span className="import-price">{money(r)}</span>
                </label>
              );
            })}
          </div>
          <button className="btn" type="button" onClick={() => void add()} disabled={busy || picked.size === 0}>
            {busy ? t("Ajout…", "Adding…") : `${t("Ajouter au mix", "Add to the mix")} (${picked.size})`}
          </button>
        </>
      )}
      <p className="hint" style={{ marginTop: 12 }}>
        <a href={`https://www.discogs.com/seller/${encodeURIComponent(parseSellerUsername(seller) ?? "")}/profile`} target="_blank" rel="noopener noreferrer">Data provided by Discogs.</a>{" "}
        This application uses Discogs&apos; API but is not affiliated with, sponsored or endorsed by Discogs.
      </p>
    </div>
  );
}
