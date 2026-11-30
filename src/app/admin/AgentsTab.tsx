"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Status = "en_cours" | "a_valider" | "valide" | "a_modifier";
type Item = { id: string; day: string; agent: string; title: string; summary: string | null; body: string | null; status: Status; note: string | null; created_at: string; updated_at: string };
type DayInfo = { day: string; total: number; toValidate: number };
type Payload = { items: Item[]; day: string; today: string; days: DayInfo[]; tableMissing: boolean };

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

  function typing(it: Item, value: string) {
    setData((p) => p && { ...p, items: p.items.map((x) => (x.id === it.id ? { ...x, note: value } : x)) });
    clearTimeout(timers.current[it.id]);
    timers.current[it.id] = setTimeout(() => void post({ id: it.id, note: value }), 700);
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
                  {open === it.id && <pre className="agent-body">{it.body}</pre>}
                </>
              )}
              <div className="admin-filters" style={{ marginTop: 10 }}>
                <button className={`chip${it.status === "valide" ? " is-selected" : ""}`} onClick={() => void setStatus(it, it.status === "valide" ? "a_valider" : "valide")}>Validé</button>
                <button className={`chip${it.status === "a_modifier" ? " is-selected" : ""}`} onClick={() => void setStatus(it, it.status === "a_modifier" ? "a_valider" : "a_modifier")}>À modifier</button>
              </div>
              <input className="admin-search" style={{ width: "100%", marginTop: 8 }} placeholder="Ta consigne pour demain (facultatif)" maxLength={2000} value={it.note ?? ""} onChange={(e) => typing(it, e.target.value)} />
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
