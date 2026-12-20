"use client";

import BackButton from "@/components/BackButton";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";
import DiscogsLink from "@/components/DiscogsLink";
import SwapVideo from "@/components/SwapVideo";
import DiscogsImport from "@/components/DiscogsImport";
import { REC_COLS, eur, parseListingId, parseReleaseId, recName, recSub, parseYoutubeId, type SwapRecord, type SwapStatus } from "@/lib/swap";

const TABS: SwapStatus[] = ["swap", "keep", "want"];

/** Ma bibliothèque Swapper : disques à échanger, à garder, recherchés. Saisie à la main ou import de ce que tu choisis sur ton compte Discogs. */
export default function BibliothequePage() {
  const t = useT();
  const { session, ready } = useSession();
  const uid = session?.user.id ?? null;
  const [recs, setRecs] = useState<SwapRecord[] | null>(null);
  const [tab, setTab] = useState<SwapStatus>("swap");
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [hasProfile, setHasProfile] = useState(true);

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !uid) return;
    const [{ data }, { data: prof }] = await Promise.all([
      sb.from("swap_records").select(REC_COLS).eq("user_id", uid).neq("status", "done").order("created_at", { ascending: false }).limit(400),
      sb.from("swap_profiles").select("user_id").eq("user_id", uid).maybeSingle(),
    ]);
    setRecs((data ?? []) as SwapRecord[]);
    setHasProfile(Boolean(prof));
  }, [uid]);
  useEffect(() => { void load(); }, [load]);

  async function move(r: SwapRecord, status: SwapStatus) {
    await getSupabase()?.from("swap_records").update({ status }).eq("id", r.id);
    void load();
  }
  async function remove(r: SwapRecord) {
    await getSupabase()?.from("swap_records").delete().eq("id", r.id);
    void load();
  }

  if (!ready) return <div className="fav-page muted">{t("Chargement…", "Loading…")}</div>;
  if (!session) return <div className="fav-page"><h1 className="display">{t("Ma bibliothèque", "My library")}</h1><p className="muted" style={{ margin: "10px 0" }}>{t("Connecte-toi pour gérer ta bibliothèque d'échange.", "Log in to manage your swap library.")}</p><Link className="btn" href="/connexion?next=/echanger/bibliotheque">{t("Se connecter", "Log in")}</Link></div>;

  const label: Record<SwapStatus, string> = { swap: t("À swapper", "To swap"), keep: t("Je garde", "Keeping"), want: t("Je cherche", "Wanted"), done: "" };
  const list = (recs ?? []).filter((r) => r.status === tab);
  return (
    <div className="fav-page">
      <p className="hint"><Link href="/echanger">← {t("Swapper", "Swap")}</Link></p>
      <BackButton fallback="/echanger" />
      <h1 className="display">{t("Ma bibliothèque", "My library")}</h1>
      {!hasProfile && <p className="error">{t("Complète d'abord ton profil Swapper pour que les autres te voient.", "Complete your swap profile first so others can see you.")} <Link href="/echanger">{t("Ouvrir", "Open")}</Link></p>}
      <div className="swap-modes" style={{ margin: "12px 0" }}>
        {TABS.map((s) => <button key={s} type="button" className={`chip${tab === s ? " is-selected" : ""}`} onClick={() => setTab(s)}>{label[s]} · {(recs ?? []).filter((r) => r.status === s).length}</button>)}
        <button type="button" className="btn" onClick={() => setAdding((a) => !a)}>＋ {t("Ajouter", "Add")}</button>
        <button type="button" className="btn-ghost" onClick={() => setImporting((a) => !a)} aria-expanded={importing}>{t("Importer depuis Discogs", "Import from Discogs")}</button>
      </div>
      {importing && <DiscogsImport existing={new Set((recs ?? []).map((r) => r.release_id).filter((x): x is number => x != null))} onDone={() => void load()} />}
      {adding && <AddForm defaultStatus={tab} onSaved={() => { setAdding(false); void load(); }} />}
      {recs === null ? <p className="muted">{t("Chargement…", "Loading…")}</p> : list.length === 0 ? <p className="muted">{t("Rien ici pour l'instant.", "Nothing here yet.")}</p> : (
        <div className="swap-list">
          {list.map((r) => (
            <div key={r.id} className="swap-card">
              <div className="swap-card-top"><strong>{recName(r)}</strong><span>{eur(r.value_eur)}</span></div>
              <div className="muted">{[recSub(r), r.label, r.condition].filter(Boolean).join(" · ")}</div>

              <div className="swap-actions">
                <DiscogsLink releaseId={r.release_id} className="dg-sm" />
                <SwapVideo releaseId={r.release_id} videoId={r.video_id} />
                {TABS.filter((s) => s !== r.status).map((s) => <button key={s} type="button" className="chip" onClick={() => void move(r, s)}>→ {label[s]}</button>)}
                <button type="button" className="chip" onClick={() => void remove(r)}>{t("Supprimer", "Delete")}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AddForm({ defaultStatus, onSaved }: { defaultStatus: SwapStatus; onSaved: () => void }) {
  const t = useT();
  const [f, setF] = useState({ artist: "", title: "", label: "", condition: "", value: "", discogs: "", video: "", status: defaultStatus === "done" ? "swap" : defaultStatus });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function save() {
    const sb = getSupabase();
    if (!sb) return;
    if (!f.artist.trim() && !f.title.trim()) return setErr(t("Indique au moins l'artiste ou le titre.", "Enter at least the artist or the title."));
    setBusy(true);
    setErr(null);
    let rel = f.discogs.trim() ? parseReleaseId(f.discogs) : null;
    const listing = f.discogs.trim() && !rel ? parseListingId(f.discogs) : null;
    if (listing) {
      try {
        const res = await fetch(`/api/discogs/listing/${listing}`);
        rel = res.ok ? ((await res.json()) as { releaseId?: number }).releaseId ?? null : null;
      } catch {
        rel = null;
      }
    }
    if (f.discogs.trim() && !rel) {
      setBusy(false);
      return setErr(t("Lien Discogs non reconnu (colle l'adresse de la page du disque ou de ton annonce).", "Discogs link not recognised (paste the record page or your listing address)."));
    }
    const vid = f.video.trim() ? parseYoutubeId(f.video) : null;
    if (f.video.trim() && !vid) {
      setBusy(false);
      return setErr(t("Lien YouTube non reconnu.", "YouTube link not recognised."));
    }
    const value = f.value.trim() ? Number(f.value.replace(",", ".")) : null;
    if (value !== null && (!Number.isFinite(value) || value < 0 || value > 100000)) {
      setBusy(false);
      return setErr(t("Valeur invalide.", "Invalid value."));
    }
    const { error } = await sb.from("swap_records").insert({ artist: f.artist.trim() || null, title: f.title.trim() || null, label: f.label.trim() || null, condition: f.condition.trim() || null, value_eur: value, release_id: rel, video_id: vid, status: f.status });
    setBusy(false);
    if (error) return setErr(error.message.includes("Limite") ? t("Limite de 400 disques atteinte.", "Limit of 400 records reached.") : t("Impossible d'enregistrer pour le moment.", "Could not save right now."));
    onSaved();
  }
  return (
    <div className="swap-add form-stack">
      <div className="form-grid">
        <div className="field"><label htmlFor="a-artist">{t("Artiste ou compilation", "Artist or compilation")}</label><input id="a-artist" value={f.artist} maxLength={120} onChange={set("artist")} /></div>
        <div className="field"><label htmlFor="a-title">{t("Titre (facultatif si plusieurs morceaux)", "Title (optional for multi-track records)")}</label><input id="a-title" value={f.title} maxLength={160} onChange={set("title")} /></div>
        <div className="field"><label htmlFor="a-label">{t("Label (facultatif)", "Label (optional)")}</label><input id="a-label" value={f.label} maxLength={120} onChange={set("label")} /></div>
        <div className="field"><label htmlFor="a-cond">{t("État (ex. NM, VG+)", "Condition (e.g. NM, VG+)")}</label><input id="a-cond" value={f.condition} maxLength={40} onChange={set("condition")} /></div>
        <div className="field"><label htmlFor="a-val">{t("Ma valeur estimée (€)", "My estimated value (€)")}</label><input id="a-val" inputMode="decimal" value={f.value} onChange={set("value")} /></div>
        <div className="field"><label htmlFor="a-st">{t("Statut", "Status")}</label><select id="a-st" value={f.status} onChange={set("status")}><option value="swap">{t("À swapper", "To swap")}</option><option value="keep">{t("Je garde", "Keeping")}</option><option value="want">{t("Je cherche", "Wanted")}</option></select></div>
        <div className="field field-wide"><label htmlFor="a-d">{t("Lien Discogs du disque (page du disque ou ton annonce ; facultatif, pour l'écoute et le caddie)", "Discogs link (optional, for listening and the cart link)")}</label><input id="a-d" value={f.discogs} onChange={set("discogs")} placeholder="https://www.discogs.com/release/…" /></div>
        <div className="field field-wide"><label htmlFor="a-v">{t("Lien YouTube (facultatif)", "YouTube link (optional)")}</label><input id="a-v" value={f.video} onChange={set("video")} placeholder="https://youtu.be/…" /></div>
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      <button type="button" className="btn" disabled={busy} onClick={() => void save()}>{t("Ajouter à ma bibliothèque", "Add to my library")}</button>
    </div>
  );
}
