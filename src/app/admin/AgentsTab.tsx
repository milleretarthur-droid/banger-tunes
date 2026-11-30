"use client";

import PilotageTab from "./PilotageTab";
import { MiniMarkdown } from "@/lib/mini-markdown";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Status = "en_cours" | "a_valider" | "valide" | "a_modifier";
type Item = { id: string; day: string; agent: string; title: string; summary: string | null; body: string | null; status: Status; note: string | null; created_at: string; updated_at: string };
type Decision = { id: string; day: string; agent: string; question: string; why: string | null; options: { v: string; label: string }[]; reco: string | null; answer: string | null; note: string | null; created_at: string; answered_at: string | null };
type Msg = { id: string; journal_id: string; author: string; body: string; created_at: string; read_at: string | null };
type DayInfo = { day: string; total: number; toValidate: number };
type Payload = { items: Item[]; decisions: Decision[]; day: string; today: string; days: DayInfo[]; tableMissing: boolean; messages?: Msg[]; messagesMissing?: boolean };

const LABEL: Record<Status, string> = { en_cours: "En cours", a_valider: "À valider", valide: "Validé", a_modifier: "À modifier" };
const AGENT_ORDER = ["Chef de cabinet", "Directeur commercial", "CMO", "CFO", "Service client", "CTO"];
const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const timeFmt = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
const niceDay = (d: string) => dayFmt.format(new Date(`${d}T12:00:00Z`));

export default function AgentsTab({ token }: { token: string }) {
  const [data, setData] = useState<Payload | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const load = useCallback(async (d: string | null) => {
    const res = await fetch(`/api/admin/agents${d ? `?day=${d}` : ""}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!res.ok) return setMsg("Chargement impossible.");
    const p = (await res.json()) as Payload;
    setData(p);
    setDay((cur) => cur ?? p.day);
  }, [token]);

  useEffect(() => { void load(day); }, [load, day]);
  // Les agents écrivent toute la journée : rafraîchissement discret toutes les 60 s.
  useEffect(() => {
    const t = setInterval(() => void load(day), 60_000);
    return () => clearInterval(t);
  }, [load, day]);

  async function post(body: object) {
    const res = await fetch("/api/admin/agents", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    if (!res.ok) { setMsg(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Enregistrement impossible."); return null; }
    setMsg(null);
    return (await res.json()) as { count?: number };
  }

  async function setStatus(it: Item, status: Status) {
    setData((p) => p && { ...p, items: p.items.map((x) => (x.id === it.id ? { ...x, status } : x)) });
    await post({ id: it.id, status });
    void load(day);
  }

  async function answer(d: Decision, v: string | null) {
    setData((p) => p && { ...p, decisions: p.decisions.map((x) => (x.id === d.id ? { ...x, answer: v, answered_at: v ? new Date().toISOString() : null } : x)) });
    await post({ action: "answer_decision", id: d.id, answer: v });
    void load(day);
  }

  function typingDecision(d: Decision, value: string) {
    setData((p) => p && { ...p, decisions: p.decisions.map((x) => (x.id === d.id ? { ...x, note: value } : x)) });
    clearTimeout(timers.current[d.id]);
    timers.current[d.id] = setTimeout(() => void post({ action: "answer_decision", id: d.id, note: value }), 700);
  }

  function typing(it: Item, value: string) {
    setData((p) => p && { ...p, items: p.items.map((x) => (x.id === it.id ? { ...x, note: value } : x)) });
    clearTimeout(timers.current[it.id]);
    timers.current[it.id] = setTimeout(() => void post({ id: it.id, note: value }), 700);
  }

  async function copy(it: Item) {
    try {
      await navigator.clipboard.writeText(`${it.title}\n\n${it.body ?? it.summary ?? ""}`);
      setCopied(it.id);
      setTimeout(() => setCopied((c) => (c === it.id ? null : c)), 1800);
    } catch { setMsg("Copie impossible : sélectionne le texte à la main."); }
  }

  async function send(it: Item) {
    const text = (drafts[it.id] ?? "").trim();
    if (!text) return;
    const res = await fetch("/api/admin/agents", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ action: "send_message", journal_id: it.id, text }) });
    const j = (await res.json().catch(() => null)) as { error?: string; message?: Msg } | null;
    if (!res.ok || !j?.message) return setMsg(j?.error ?? "Envoi impossible.");
    setMsg(null);
    setDrafts((d) => ({ ...d, [it.id]: "" }));
    setData((p) => p && { ...p, messages: [...(p.messages ?? []), j.message!] });
  }

  async function validateAll() {
    if (!day) return;
    const r = await post({ action: "validate_all", day });
    if (r) setMsg(`${r.count ?? 0} livrable(s) validé(s).`);
    void load(day);
  }

  const groups = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const it of data?.items ?? []) m.set(it.agent, [...(m.get(it.agent) ?? []), it]);
    return [...m.entries()].sort((a, b) => (AGENT_ORDER.indexOf(a[0]) + 1 || 99) - (AGENT_ORDER.indexOf(b[0]) + 1 || 99));
  }, [data]);

  if (!data) return <p className="muted">{msg ?? "Chargement…"}</p>;
  if (data.tableMissing) return <p className="error">La table « agent_journal » n&apos;existe pas : lance le SQL du lot 29 (supabase/lot29.sql) dans Supabase.</p>;

  const openDecisions = data.decisions.filter((d) => !d.answered_at);
  const doneDecisions = data.decisions.filter((d) => d.answered_at).slice(0, 8);
  const renderDecision = (d: Decision) => (
    <div className="panel pilot-card" key={d.id}>
      <p><strong>{d.question}</strong> <span className="hint">· {d.agent}</span></p>
      {d.why && <p className="hint">{d.why}</p>}
      <div className="admin-filters" style={{ marginTop: 8 }}>
        {d.options.map((o) => (
          <button key={o.v} className={`chip${d.answer === o.v ? " is-selected" : ""}`} onClick={() => void answer(d, d.answer === o.v ? null : o.v)}>
            {o.label}{d.reco === o.v ? " ★" : ""}
          </button>
        ))}
      </div>
      <input className="admin-search" style={{ width: "100%", marginTop: 8 }} placeholder="Précision ou autre réponse (facultatif)" maxLength={2000} value={d.note ?? ""} onChange={(e) => typingDecision(d, e.target.value)} />
    </div>
  );
  const count = (s: Status) => data.items.filter((i) => i.status === s).length;
  const isToday = data.day === data.today;
  const idx = data.days.findIndex((d) => d.day === data.day);
  const newer = idx > 0 ? data.days[idx - 1].day : null;
  const older = idx >= 0 && idx < data.days.length - 1 ? data.days[idx + 1].day : data.days.find((d) => d.day < data.day)?.day ?? null;

  return (
    <>
      <p className="hint" style={{ marginBottom: 14 }}>
        Les agents avancent toute la journée et déposent ici leurs travaux. Le soir, tu valides ou tu demandes des modifications : ils reprennent le lendemain à partir de tes notes. Aucun agent n&apos;envoie, ne publie ni ne contacte quelqu&apos;un.
      </p>
      {msg && <p className="info" style={{ marginBottom: 14 }}>{msg}</p>}

      <h2 className="pilot-h" style={{ marginTop: 0 }}>À trancher aujourd&apos;hui{openDecisions.length > 0 ? ` (${openDecisions.length})` : ""}</h2>
      {openDecisions.length === 0 ? <p className="hint">Aucune décision en attente : les agents avancent seuls.</p> : openDecisions.map(renderDecision)}
      {doneDecisions.length > 0 && (
        <details style={{ marginTop: 10 }}>
          <summary className="hint" style={{ cursor: "pointer" }}>Décisions récentes déjà tranchées ({doneDecisions.length})</summary>
          {doneDecisions.map(renderDecision)}
        </details>
      )}

      <h2 className="pilot-h">Lots de développement</h2>
      <p className="hint" style={{ marginBottom: 10 }}>
        Chaque lot se débloque selon tes réponses. Le CTO construit automatiquement le premier lot prêt (chaque jour ouvré) et te donne le lien de fusion dans la journée ci-dessous.
      </p>
      <PilotageTab token={token} compact />

      <h2 className="pilot-h">Journée des agents</h2>
      <div className="agents-bar">
        <button className="btn-ghost" disabled={!older} onClick={() => older && setDay(older)}>← Jour précédent</button>
        <strong style={{ textTransform: "capitalize" }}>{niceDay(data.day)}{isToday ? " · aujourd'hui" : ""}</strong>
        <button className="btn-ghost" disabled={!newer} onClick={() => newer && setDay(newer)}>Jour suivant →</button>
        {!isToday && <button className="btn-ghost" onClick={() => setDay(data.today)}>Aujourd&apos;hui</button>}
      </div>

      <div className="agents-counts">
        {(["en_cours", "a_valider", "valide", "a_modifier"] as Status[]).map((s) => (
          <span key={s} className={`agent-badge is-${s}`}>{count(s)} {LABEL[s].toLowerCase()}</span>
        ))}
        <button className="btn" style={{ marginLeft: "auto" }} disabled={count("a_valider") === 0} onClick={() => void validateAll()}>
          Valider tout le bilan ({count("a_valider")})
        </button>
      </div>

      {groups.length === 0 && <p className="muted" style={{ marginTop: 18 }}>Rien de déposé ce jour-là pour l&apos;instant. Les premiers travaux arrivent au fil de la matinée.</p>}

      {groups.map(([agent, items]) => (
        <section key={agent} className="agent-block">
          <h2 className="pilot-h" style={{ marginTop: 22 }}>
            {agent} <span className="hint" style={{ fontFamily: "inherit", textTransform: "none", fontSize: 13 }}>
              · dernière activité {timeFmt.format(new Date(items.reduce((m, i) => (i.updated_at > m ? i.updated_at : m), items[0].updated_at)))}
            </span>
          </h2>
          {items.map((it) => (
            <div className={`panel pilot-card agent-card is-${it.status}`} key={it.id}>
              <div className="pilot-lot-head">
                <strong>{it.title}</strong>
                <span className={`agent-badge is-${it.status}`}>{LABEL[it.status]}</span>
              </div>
              {it.summary && <p className="muted" style={{ whiteSpace: "pre-wrap" }}>{it.summary}</p>}
              {it.body && (
                <>
                  <button className="btn-ghost" style={{ marginTop: 8 }} onClick={() => setOpen(open === it.id ? null : it.id)}>
                    {open === it.id ? "Masquer le détail" : "Lire le détail"}
                  </button>
                  {open === it.id && <div className="agent-body"><button className="btn-ghost agent-copy" onClick={() => void copy(it)}>{copied === it.id ? "Copié ✓" : "Copier le texte"}</button><MiniMarkdown text={it.body} /></div>}
                </>
              )}
              <div className="admin-filters" style={{ marginTop: 10 }}>
                <button className={`chip${it.status === "valide" ? " is-selected" : ""}`} onClick={() => void setStatus(it, it.status === "valide" ? "a_valider" : "valide")}>Validé</button>
                <button className={`chip${it.status === "a_modifier" ? " is-selected" : ""}`} onClick={() => void setStatus(it, it.status === "a_modifier" ? "a_valider" : "a_modifier")}>À modifier</button>
              </div>
              {!data.messagesMissing && (() => {
                const thread = (data.messages ?? []).filter((m) => m.journal_id === it.id);
                return (
                  <div className="agent-thread">
                    {thread.length > 0 && (
                      <ul className="agent-msgs">
                        {thread.map((m) => (
                          <li key={m.id} className={m.author === "Arthur" ? "is-me" : "is-agent"}>
                            <span className="hint">{m.author} · {timeFmt.format(new Date(m.created_at))}{m.author === "Arthur" && !m.read_at ? " · pas encore lu" : ""}</span>
                            <div style={{ whiteSpace: "pre-wrap" }}>{m.body}</div>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="agent-compose">
                      <textarea className="admin-search" rows={2} maxLength={4000} placeholder={`Écrire à ${it.agent} à propos de ce livrable…`} value={drafts[it.id] ?? ""} onChange={(e) => setDrafts((d) => ({ ...d, [it.id]: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send(it); }} />
                      <button className="btn" disabled={!(drafts[it.id] ?? "").trim()} onClick={() => void send(it)}>Envoyer</button>
                    </div>
                    <p className="hint" style={{ marginTop: 4 }}>L&apos;agent lit ton message et répond à son prochain passage planifié (pas en direct).</p>
                  </div>
                );
              })()}
              <input className="admin-search" style={{ width: "100%", marginTop: 8 }} placeholder="Ta consigne pour demain (facultatif)" maxLength={2000} value={it.note ?? ""} onChange={(e) => typing(it, e.target.value)} />
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
