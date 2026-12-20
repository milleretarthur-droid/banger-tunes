"use client";

import BackButton from "@/components/BackButton";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";
import DiscogsLink from "@/components/DiscogsLink";
import SwapVideo from "@/components/SwapVideo";
import { REC_COLS, eur, recName, recSub, type SwapProfile, type SwapProposal, type SwapRecord } from "@/lib/swap";

type Msg = { id: string; sender: string; body: string; created_at: string };
type Item = { record_id: string; owner_id: string };

/** Un swap : les deux lots, l'écart de valeur, le fil de messages et les actions (accepter, refuser, annuler, terminé, signaler). */
export default function PropositionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useT();
  const { session, ready } = useSession();
  const uid = session?.user.id ?? null;
  const [p, setP] = useState<SwapProposal | null | undefined>(undefined);
  const [items, setItems] = useState<Item[]>([]);
  const [recs, setRecs] = useState<Map<string, SwapRecord>>(new Map());
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  const [reported, setReported] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  const notify = useCallback(async (kind: "message" | "status") => {
    const token = (await getSupabase()?.auth.getSession())?.data.session?.access_token;
    void fetch("/api/swap/notify", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ proposalId: id, kind }) });
  }, [id]);

  const loadMsgs = useCallback(async () => {
    const { data } = (await getSupabase()?.from("swap_messages").select("id,sender,body,created_at").eq("proposal_id", id).order("created_at").limit(300)) ?? { data: [] };
    setMsgs((data ?? []) as Msg[]);
  }, [id]);

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !uid) return;
    const { data: prop } = await sb.from("swap_proposals").select("*").eq("id", id).maybeSingle();
    setP((prop as SwapProposal | null) ?? null);
    if (!prop) return;
    const { data: its } = await sb.from("swap_proposal_items").select("record_id,owner_id").eq("proposal_id", id);
    const list = (its ?? []) as Item[];
    setItems(list);
    const ids = list.map((i) => i.record_id);
    const [{ data: rs }, { data: profs }] = await Promise.all([
      ids.length ? sb.from("swap_records").select(REC_COLS).in("id", ids) : Promise.resolve({ data: [] }),
      sb.from("swap_profiles").select("user_id,display_name").in("user_id", [(prop as SwapProposal).from_user, (prop as SwapProposal).to_user]),
    ]);
    setRecs(new Map(((rs ?? []) as SwapRecord[]).map((r) => [r.id, r])));
    setNames(new Map(((profs ?? []) as Pick<SwapProfile, "user_id" | "display_name">[]).map((x) => [x.user_id, x.display_name])));
    await loadMsgs();
  }, [id, uid, loadMsgs]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!uid) return;
    const timer = window.setInterval(() => void loadMsgs(), 10000);
    return () => window.clearInterval(timer);
  }, [uid, loadMsgs]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "nearest" }); }, [msgs.length]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setErr(null);
    const { error } = (await getSupabase()?.from("swap_messages").insert({ proposal_id: id, body: body.slice(0, 1000) })) ?? { error: true };
    if (error) return setErr(t("Message non envoyé.", "Message not sent."));
    setText("");
    void loadMsgs();
    void notify("message");
  }
  async function setStatus(status: SwapProposal["status"]) {
    setErr(null);
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.from("swap_proposals").update({ status }).eq("id", id);
    if (error) return setErr(t("Action impossible pour le moment.", "Could not do that right now."));
    if (status === "done") {
      const mineIds = items.filter((i) => i.owner_id === uid).map((i) => i.record_id);
      if (mineIds.length) await sb.from("swap_records").update({ status: "done" }).in("id", mineIds);
    }
    void notify("status");
    void load();
  }
  async function report() {
    const sb = getSupabase();
    if (!sb || !p || reason.trim().length < 3) return setErr(t("Explique en quelques mots (3 caractères minimum).", "Explain in a few words (3 characters minimum)."));
    const target = p.from_user === uid ? p.to_user : p.from_user;
    const { error } = await sb.from("swap_reports").insert({ target_user: target, proposal_id: id, reason: reason.trim().slice(0, 1000) });
    if (error) return setErr(t("Signalement non envoyé.", "Report not sent."));
    setReported(true);
    setReporting(false);
  }

  if (!ready || p === undefined) return <div className="fav-page muted">{t("Chargement…", "Loading…")}</div>;
  if (!session) return <div className="fav-page"><Link className="btn" href={`/connexion?next=/echanger/proposition/${id}`}>{t("Se connecter", "Log in")}</Link></div>;
  if (!p) return <div className="fav-page"><p className="muted">{t("Swap introuvable.", "Swap not found.")}</p><Link href="/echanger/propositions">← {t("Mes swaps", "My swaps")}</Link></div>;

  const meIsTo = p.to_user === uid;
  const otherId = meIsTo ? p.from_user : p.to_user;
  const lot = (owner: string) => items.filter((i) => i.owner_id === owner).map((i) => recs.get(i.record_id)).filter((r): r is SwapRecord => Boolean(r));
  const iGive = lot(uid!);
  const iGet = lot(otherId);
  const total = (l: SwapRecord[]) => l.reduce((s, r) => s + (r.value_eur ?? 0), 0);
  const gap = Math.round((total(iGet) - total(iGive)) * 100) / 100;
  const stLabel: Record<SwapProposal["status"], string> = { pending: t("En attente", "Pending"), accepted: t("Acceptée", "Accepted"), declined: t("Refusée", "Declined"), cancelled: t("Annulée", "Cancelled"), done: t("Terminée", "Done") };
  const canTalk = p.status === "pending" || p.status === "accepted";

  return (
    <div className="fav-page">
      <p className="hint"><Link href="/echanger/propositions">← {t("Mes swaps", "My swaps")}</Link></p>
      <BackButton fallback="/echanger/propositions" />
      <h1 className="display">{t("Swap avec", "Swap with")} {names.get(otherId) ?? "?"}</h1>
      <p className="muted"><span className="swap-tag swap-tag-on">{stLabel[p.status]}</span> · {p.handover === "hand" ? t("En main propre", "In person") : t("Envoi, frais partagés", "Shipping, shared costs")}</p>

      <div className="swap-balance">
        <div><h2 className="swap-h">{t("Je reçois", "I receive")}</h2>{iGet.map((r) => <RecRow key={r.id} r={r} />)}<strong>{eur(total(iGet))}</strong></div>
        <div><h2 className="swap-h">{t("Je donne", "I give")}</h2>{iGive.map((r) => <RecRow key={r.id} r={r} />)}<strong>{eur(total(iGive))}</strong></div>
      </div>
      <p className="hint">{gap === 0 ? t("Valeurs équilibrées.", "Values balanced.") : `${t("Écart", "Gap")} : ${eur(Math.abs(gap))} (${gap > 0 ? t("tu reçois plus", "you receive more") : t("tu donnes plus", "you give more")}). ${t("À régler librement entre vous.", "Settle it freely between you.")}`}</p>

      <div className="control-meta" style={{ margin: "10px 0" }}>
        {p.status === "pending" && meIsTo && <><button type="button" className="btn" onClick={() => void setStatus("accepted")}>{t("Accepter", "Accept")}</button><button type="button" className="btn-ghost" onClick={() => void setStatus("declined")}>{t("Refuser", "Decline")}</button></>}
        {p.status === "pending" && !meIsTo && <button type="button" className="btn-ghost" onClick={() => void setStatus("cancelled")}>{t("Annuler ma proposition", "Cancel my proposal")}</button>}
        {p.status === "accepted" && <><button type="button" className="btn" onClick={() => void setStatus("done")}>{t("Swap terminé", "Swap completed")}</button><button type="button" className="btn-ghost" onClick={() => void setStatus("cancelled")}>{t("Annuler", "Cancel")}</button></>}
      </div>

      <h2 className="swap-h">{t("Messages", "Messages")}</h2>
      <div className="swap-thread" aria-live="polite">
        {msgs.length === 0 && <p className="muted">{t("Aucun message. Propose un lieu, une date ou règle l'écart ici.", "No messages. Suggest a place, a date or settle the gap here.")}</p>}
        {msgs.map((m) => <div key={m.id} className={`swap-msg${m.sender === uid ? " swap-msg-me" : ""}`}><span className="muted">{m.sender === uid ? t("Moi", "Me") : names.get(m.sender) ?? "?"} · {new Date(m.created_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</span><p>{m.body}</p></div>)}
        <div ref={bottom} />
      </div>
      {canTalk && (
        <div className="swap-compose">
          <textarea rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} aria-label={t("Ton message", "Your message")} placeholder={t("Ton message…", "Your message…")} />
          <button type="button" className="btn" onClick={() => void send()}>{t("Envoyer", "Send")}</button>
        </div>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      <p className="hint" style={{ marginTop: 16 }}>{t("Banger Tunes met en relation ; la remise et l'envoi se font entre vous. Ne donne ton adresse qu'à la personne avec qui tu as confiance.", "Banger Tunes connects you; handover and shipping are between you two. Only share your address with someone you trust.")}</p>
      {reported ? <p className="hint">{t("Signalement envoyé, merci.", "Report sent, thank you.")}</p> : reporting ? (
        <div className="field"><label htmlFor="sw-rep">{t("Que s'est-il passé ?", "What happened?")}</label><textarea id="sw-rep" rows={3} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} /><button type="button" className="btn-ghost" onClick={() => void report()}>{t("Envoyer le signalement", "Send report")}</button></div>
      ) : <button type="button" className="footer-link-btn" onClick={() => setReporting(true)}>{t("Signaler ce membre", "Report this member")}</button>}
    </div>
  );
}

function RecRow({ r }: { r: SwapRecord }) {
  return (
    <div className="swap-rec">
      <div><strong>{recName(r)}</strong><br /><span className="muted">{[recSub(r), eur(r.value_eur)].filter(Boolean).join(" · ")}</span></div>
      <div className="swap-actions"><DiscogsLink releaseId={r.release_id} className="dg-sm" /><SwapVideo releaseId={r.release_id} videoId={r.video_id} /></div>
    </div>
  );
}
