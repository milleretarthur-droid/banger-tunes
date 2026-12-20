"use client";

import BackButton from "@/components/BackButton";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";
import DiscogsLink from "@/components/DiscogsLink";
import SwapVideo from "@/components/SwapVideo";
import { REC_COLS, distanceKm, eur, recName, recSub, type SwapProfile, type SwapRecord } from "@/lib/swap";

/** Bibliothèque d'un membre : on écoute ses disques, on coche ceux qu'on veut et ceux qu'on offre en retour, puis on propose. */
export default function MembrePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useT();
  const router = useRouter();
  const { session, ready } = useSession();
  const uid = session?.user.id ?? null;
  const [other, setOther] = useState<SwapProfile | null | undefined>(undefined);
  const [me, setMe] = useState<SwapProfile | null>(null);
  const [theirs, setTheirs] = useState<SwapRecord[]>([]);
  const [mine, setMine] = useState<SwapRecord[]>([]);
  const [get, setGet] = useState<Set<string>>(new Set());
  const [give, setGive] = useState<Set<string>>(new Set());
  const [handover, setHandover] = useState<"hand" | "ship">("ship");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !uid) return;
    void (async () => {
      const [{ data: o }, { data: m }, { data: tr }, { data: mr }] = await Promise.all([
        sb.from("swap_profiles").select("*").eq("user_id", id).maybeSingle(),
        sb.from("swap_profiles").select("*").eq("user_id", uid).maybeSingle(),
        sb.from("swap_records").select(REC_COLS).eq("user_id", id).eq("status", "swap").limit(400),
        sb.from("swap_records").select(REC_COLS).eq("user_id", uid).eq("status", "swap").limit(400),
      ]);
      setOther((o as SwapProfile | null) ?? null);
      setMe((m as SwapProfile | null) ?? null);
      setTheirs((tr ?? []) as SwapRecord[]);
      setMine((mr ?? []) as SwapRecord[]);
      if (o && m) setHandover((o as SwapProfile).meet_local && (m as SwapProfile).meet_local ? "hand" : "ship");
    })();
  }, [id, uid]);

  const km = other && me ? distanceKm(me, other) : null;
  const canHand = Boolean(other?.meet_local && me?.meet_local);
  const canShip = Boolean(other?.ship_europe && me?.ship_europe);
  const sum = (set: Set<string>, list: SwapRecord[]) => list.filter((r) => set.has(r.id)).reduce((s, r) => s + (r.value_eur ?? 0), 0);
  const gap = useMemo(() => Math.round((sum(get, theirs) - sum(give, mine)) * 100) / 100, [get, give, theirs, mine]); // eslint-disable-line react-hooks/exhaustive-deps

  function flip(set: Set<string>, setter: (s: Set<string>) => void, key: string) {
    const n = new Set(set);
    if (n.has(key)) n.delete(key); else n.add(key);
    setter(n);
  }

  async function propose() {
    const sb = getSupabase();
    if (!sb || !uid) return;
    if (get.size === 0) return setErr(t("Coche au moins un disque que tu veux recevoir.", "Tick at least one record you want to receive."));
    if (give.size === 0) return setErr(t("Coche au moins un de tes disques à offrir en retour.", "Tick at least one of your records to offer."));
    if (!canHand && !canShip) return setErr(t("Vos modes de swap ne correspondent pas (ville ou envoi).", "Your swap modes don't match (city or shipping)."));
    setBusy(true);
    setErr(null);
    const { data: p, error } = await sb.from("swap_proposals").insert({ to_user: id, handover }).select("id").single();
    if (error || !p) {
      setBusy(false);
      return setErr(error?.message.includes("Limite") ? t("Trop de propositions en attente (20 maximum).", "Too many pending proposals (20 max).") : t("Impossible d'envoyer pour le moment.", "Could not send right now."));
    }
    const items = [...[...get].map((rid) => ({ proposal_id: p.id, record_id: rid, owner_id: id })), ...[...give].map((rid) => ({ proposal_id: p.id, record_id: rid, owner_id: uid }))];
    const { error: e2 } = await sb.from("swap_proposal_items").insert(items);
    if (e2) {
      await sb.from("swap_proposals").update({ status: "cancelled" }).eq("id", p.id);
      setBusy(false);
      return setErr(t("Impossible d'envoyer pour le moment.", "Could not send right now."));
    }
    if (msg.trim()) await sb.from("swap_messages").insert({ proposal_id: p.id, body: msg.trim().slice(0, 1000) });
    const token = (await sb.auth.getSession()).data.session?.access_token;
    void fetch("/api/swap/notify", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ proposalId: p.id, kind: "proposal" }) });
    router.push(`/echanger/proposition/${p.id}`);
  }

  if (!ready || other === undefined) return <div className="fav-page muted">{t("Chargement…", "Loading…")}</div>;
  if (!session) return <div className="fav-page"><p className="muted">{t("Connecte-toi pour voir cette bibliothèque.", "Log in to see this library.")}</p><Link className="btn" href={`/connexion?next=/echanger/membre/${id}`}>{t("Se connecter", "Log in")}</Link></div>;
  if (!other) return <div className="fav-page"><p className="muted">{t("Ce membre n'existe pas ou n'a pas de bibliothèque.", "This member doesn't exist or has no library.")}</p><Link href="/echanger">← {t("Swapper", "Swap")}</Link></div>;
  if (!me) return <div className="fav-page"><p className="muted">{t("Crée d'abord ton profil Swapper.", "Create your swap profile first.")}</p><Link className="btn" href="/echanger">{t("Créer mon profil", "Create my profile")}</Link></div>;
  if (id === uid) return <div className="fav-page"><p className="muted">{t("C'est ta propre bibliothèque.", "This is your own library.")}</p><Link className="btn" href="/echanger/bibliotheque">{t("Ma bibliothèque", "My library")}</Link></div>;

  return (
    <div className="fav-page">
      <p className="hint"><Link href="/echanger">← {t("Swapper", "Swap")}</Link></p>
      <BackButton fallback="/echanger" />
      <h1 className="display">{other.display_name}</h1>
      <p className="muted">{other.city ?? "—"}{km !== null ? ` · ${km} km` : ""} · {other.meet_local ? t("main propre", "in person") : ""}{other.meet_local && other.ship_europe ? " · " : ""}{other.ship_europe ? t("envoi Europe", "ships in Europe") : ""}</p>

      <h2 className="swap-h">{t("Ses disques à swapper", "Records to swap")} · {theirs.length}</h2>
      <div className="swap-list">
        {theirs.map((r) => (
          <div key={r.id} className={`swap-card${get.has(r.id) ? " is-picked" : ""}`}>
            <label className="swap-pick"><input type="checkbox" checked={get.has(r.id)} onChange={() => flip(get, setGet, r.id)} /><span><strong>{recName(r)}</strong><br /><span className="muted">{[recSub(r), r.condition].filter(Boolean).join(" · ")}</span></span><span>{eur(r.value_eur)}</span></label>
            <div className="swap-actions"><DiscogsLink releaseId={r.release_id} className="dg-sm" /><SwapVideo releaseId={r.release_id} videoId={r.video_id} /></div>
          </div>
        ))}
      </div>

      <h2 className="swap-h">{t("Mes disques à offrir", "My records to offer")} · {mine.length}</h2>
      {mine.length === 0 ? <p className="muted">{t("Tu n'as aucun disque « à swapper ».", "You have no records marked “to swap”.")} <Link href="/echanger/bibliotheque">{t("Ajouter", "Add")}</Link></p> : (
        <div className="swap-list">
          {mine.map((r) => (
            <label key={r.id} className={`swap-card swap-pick${give.has(r.id) ? " is-picked" : ""}`}><input type="checkbox" checked={give.has(r.id)} onChange={() => flip(give, setGive, r.id)} /><span><strong>{recName(r)}</strong><br /><span className="muted">{recSub(r)}</span></span><span>{eur(r.value_eur)}</span></label>
          ))}
        </div>
      )}

      <div className="swap-summary">
        <div><span className="muted">{t("Je reçois", "I receive")}</span> <strong>{eur(sum(get, theirs))}</strong></div>
        <div><span className="muted">{t("Je donne", "I give")}</span> <strong>{eur(sum(give, mine))}</strong></div>
        <div><span className="muted">{t("Écart de valeur", "Value gap")}</span> <strong>{gap === 0 ? t("équilibré", "balanced") : `${eur(Math.abs(gap))} ${gap > 0 ? t(": tu reçois plus que tu donnes", ": you receive more than you give") : t(": tu donnes plus que tu reçois", ": you give more than you receive")}`}</strong></div>
        <p className="hint">{t("L'écart se règle librement entre vous, dans les messages.", "You settle the gap between you, in the messages.")}</p>
      </div>

      <div className="swap-modes" style={{ margin: "10px 0" }}>
        {canHand && <button type="button" className={`chip${handover === "hand" ? " is-selected" : ""}`} onClick={() => setHandover("hand")}>{t("En main propre", "In person")}</button>}
        {canShip && <button type="button" className={`chip${handover === "ship" ? " is-selected" : ""}`} onClick={() => setHandover("ship")}>{t("Envoi (frais partagés)", "Shipping (shared costs)")}</button>}
      </div>
      <div className="field"><label htmlFor="sw-msg">{t("Message (facultatif)", "Message (optional)")}</label><textarea id="sw-msg" rows={3} maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} /></div>
      {err && <p className="error" role="alert">{err}</p>}
      <button type="button" className="btn" disabled={busy} onClick={() => void propose()} style={{ marginTop: 10 }}>{t("Proposer le swap", "Propose the swap")}</button>
    </div>
  );
}
