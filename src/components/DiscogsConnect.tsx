"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";

export type DiscogsStatus = { connected: boolean; username?: string; collection?: number | null; wantlist?: number | null; forSale?: number | null };

/** État Discogs du compte connecté (lu en direct, rien n'est conservé côté navigateur). */
export function useDiscogs() {
  const { session } = useSession();
  const token = session?.access_token ?? null;
  const [status, setStatus] = useState<DiscogsStatus | null>(null);
  const refresh = useCallback(async () => {
    if (!token) return setStatus(null);
    try {
      const r = await fetch("/api/discogs/status", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      setStatus(r.ok ? ((await r.json()) as DiscogsStatus) : { connected: false });
    } catch {
      setStatus({ connected: false });
    }
  }, [token]);
  useEffect(() => { void refresh(); }, [refresh]);
  return { token, status, refresh };
}

/** Bloc « Discogs » de la page Compte : connecter, actualiser, déconnecter. */
export default function DiscogsConnect() {
  const t = useT();
  const { token, status, refresh } = useDiscogs();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get("discogs");
    if (!r) return;
    setMsg(r === "ok" ? null : r === "refuse" ? t("Connexion annulée sur Discogs.", "Connection cancelled on Discogs.") : r === "expire" ? t("La connexion a expiré. Réessaie.", "The connection expired. Try again.") : t("Connexion impossible pour le moment. Réessaie dans un instant.", "Could not connect right now. Try again in a moment."));
    window.history.replaceState(null, "", window.location.pathname);
  }, [t]);

  async function connect() {
    if (!token) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/discogs/connect", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const j = (await r.json()) as { url?: string; error?: string };
      if (j.url) { window.location.href = j.url; return; }
      setMsg(j.error === "not_configured" ? t("La connexion Discogs n'est pas encore activée sur ce site.", "Discogs connection is not enabled on this site yet.") : t("Discogs ne répond pas pour le moment. Réessaie dans un instant.", "Discogs is not responding right now. Try again in a moment."));
    } catch {
      setMsg(t("Connexion impossible. Vérifie ta connexion internet.", "Could not connect. Check your internet connection."));
    }
    setBusy(false);
  }
  async function disconnect() {
    if (!token) return;
    setBusy(true);
    await fetch("/api/discogs/disconnect", { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    await refresh();
    setBusy(false);
  }

  const n = (v?: number | null) => (v == null ? "–" : v.toLocaleString());
  return (
    <section className="discogs-card" aria-label="Discogs">
      <p className="mono-label">{t("Services connectés", "Connected services")}</p>
      <div className="discogs-head">
        <strong>Discogs</strong>
        {status?.connected && <span className="discogs-ok">✓ {t("Connecté", "Connected")}</span>}
      </div>
      {status === null ? (
        <p className="muted">{t("Chargement…", "Loading…")}</p>
      ) : status.connected ? (
        <>
          <p className="muted">{status.username} · {t("lecture seule", "read-only")}</p>
          <dl className="discogs-counts">
            <div><dt>{t("Collection", "Collection")}</dt><dd>{n(status.collection)}</dd></div>
            <div><dt>Wantlist</dt><dd>{n(status.wantlist)}</dd></div>
            <div><dt>{t("En vente", "For sale")}</dt><dd>{n(status.forSale)}</dd></div>
          </dl>
          <div className="control-meta">
            <Link href={`/digger/${encodeURIComponent(status.username ?? "")}`} className="btn">{t("Écouter mon bac", "Listen to my crate")}</Link>
            <button type="button" className="btn-ghost" onClick={() => void refresh()} disabled={busy}>{t("Actualiser", "Refresh")}</button>
            <button type="button" className="btn-ghost" onClick={() => void disconnect()} disabled={busy}>{t("Déconnecter", "Disconnect")}</button>
          </div>
        </>
      ) : (
        <>
          <p className="muted">{t("Retrouve ta collection, ta wantlist et tes disques en vente sur tout Banger Tunes. Tu te connectes sur Discogs : on ne voit jamais ton mot de passe, et l'accès est en lecture seule.", "Bring your collection, wantlist and records for sale across Banger Tunes. You log in on Discogs: we never see your password, and access is read-only.")}</p>
          <button type="button" className="btn" onClick={() => void connect()} disabled={busy}>{t("Connecter Discogs", "Connect Discogs")}</button>
        </>
      )}
      {msg && <p className="error" role="alert">{msg}</p>}
    </section>
  );
}

let ownedCache: { at: number; token: string; data: { collection: Set<number>; wantlist: Set<number> } | null } | null = null;

/** Disques de la collection et de la wantlist Discogs de l'utilisateur (null s'il n'est pas connecté). Gardés en mémoire 15 min, jamais enregistrés. */
export function useDiscogsOwned() {
  const { session } = useSession();
  const token = session?.access_token ?? null;
  const [data, setData] = useState<{ collection: Set<number>; wantlist: Set<number> } | null>(null);
  useEffect(() => {
    if (!token) return setData(null);
    if (ownedCache && ownedCache.token === token && Date.now() - ownedCache.at < 15 * 60_000) return setData(ownedCache.data);
    let off = false;
    fetch("/api/discogs/ids", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { connected?: boolean; collection?: number[]; wantlist?: number[] } | null) => {
        const d = j?.connected ? { collection: new Set(j.collection ?? []), wantlist: new Set(j.wantlist ?? []) } : null;
        if (j) ownedCache = { at: Date.now(), token, data: d };
        if (!off) setData(d);
      })
      .catch(() => null);
    return () => { off = true; };
  }, [token]);
  return data;
}
