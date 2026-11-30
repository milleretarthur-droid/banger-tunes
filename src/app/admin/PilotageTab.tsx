"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DECISIONS, DELIVERABLES, LOTS, NEEDS, lotState, type Answers } from "@/lib/pilotage";

const BADGE = { deploye: "Déployé", lance: "En cours", pret: "Prêt à lancer", bloque: "Bloqué" } as const;

export default function PilotageTab({ token, compact = false }: { token: string; compact?: boolean }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [loaded, setLoaded] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/pilotage", { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return setMsg("Chargement impossible.");
    const d = (await res.json()) as { rows: { key: string; answer: string | null; note: string | null }[]; tableMissing: boolean };
    setAnswers(Object.fromEntries(d.rows.map((r) => [r.key, { answer: r.answer, note: r.note }])));
    setTableMissing(d.tableMissing);
    setLoaded(true);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(key: string, patch: { answer?: string | null; note?: string | null }) {
    setAnswers((prev) => ({ ...prev, [key]: { answer: prev[key]?.answer ?? null, note: prev[key]?.note ?? null, ...patch } }));
    const res = await fetch("/api/admin/pilotage", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ key, ...patch }),
    });
    if (res.ok) {
      setMsg(null);
      setSaved(key);
      setTimeout(() => setSaved((s) => (s === key ? null : s)), 1500);
    } else setMsg(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Enregistrement impossible.");
  }

  /** Texte libre : enregistré 700 ms après la dernière frappe. */
  function typing(key: string, field: "answer" | "note", value: string) {
    setAnswers((prev) => ({ ...prev, [key]: { answer: prev[key]?.answer ?? null, note: prev[key]?.note ?? null, [field]: value } }));
    clearTimeout(timers.current[key + field]);
    timers.current[key + field] = setTimeout(() => void save(key, { [field]: value }), 700);
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMsg("Consigne copiée : colle-la dans la conversation avec Claude.");
    } catch {
      setMsg("Copie impossible : sélectionne le texte et copie-le à la main.");
    }
  }

  if (!loaded) return <p className="muted">{msg ?? "Chargement…"}</p>;

  const a = (k: string) => answers[k]?.answer ?? "";
  const total = DECISIONS.length + NEEDS.length + DELIVERABLES.length;
  const filled = DECISIONS.filter((d) => a(d.key)).length + NEEDS.filter((n) => a(n.key)).length + DELIVERABLES.filter((d) => a(d.key)).length;

  const renderDecision = (d: (typeof DECISIONS)[number]) => (
    <div className="panel pilot-card" key={d.key}>
          <p><strong>{d.question}</strong> <span className="hint">· {d.agent}</span></p>
          <p className="hint">{d.why}</p>
          <div className="admin-filters" style={{ marginTop: 8 }}>
            {d.options.map((o) => (
              <button key={o.v} className={`chip${a(d.key) === o.v ? " is-selected" : ""}`} onClick={() => void save(d.key, { answer: a(d.key) === o.v ? null : o.v })}>
                {o.label}{d.reco === o.v ? " ★" : ""}
              </button>
            ))}
          </div>
          <input className="admin-search" style={{ width: "100%", marginTop: 8 }} placeholder="Note (facultatif)" maxLength={2000} value={answers[d.key]?.note ?? ""} onChange={(e) => typing(d.key, "note", e.target.value)} />
          {saved === d.key && <span className="hint"> Enregistré ✓</span>}
        </div>
  );
  const renderNeed = (n: (typeof NEEDS)[number]) => (
    <div className="panel pilot-card" key={n.key}>
          <p><strong>{n.label}</strong></p>
          <p className="hint">{n.hint}</p>
          {n.kind === "yesno" ? (
            <div className="admin-filters" style={{ marginTop: 8 }}>
              {[["oui", "Oui"], ["non", "Pas encore"]].map(([v, l]) => (
                <button key={v} className={`chip${a(n.key) === v ? " is-selected" : ""}`} onClick={() => void save(n.key, { answer: a(n.key) === v ? null : v })}>{l}</button>
              ))}
            </div>
          ) : (
            <input className="admin-search" style={{ width: "100%", marginTop: 8 }} maxLength={2000} value={answers[n.key]?.answer ?? ""} onChange={(e) => typing(n.key, "answer", e.target.value)} />
          )}
          {saved === n.key && <span className="hint"> Enregistré ✓</span>}
        </div>
  );
  const answeredCount = DECISIONS.filter((d) => a(d.key)).length + NEEDS.filter((n) => a(n.key)).length;

  return (
    <>
      {!compact && <p className="hint" style={{ marginBottom: 14 }}>
        Réponds ici : les lots de développement se débloquent selon tes réponses. Le site ne se déploie pas tout seul : quand un lot est « Prêt à lancer », copie sa consigne et colle-la dans la conversation avec Claude, qui construit sur une branche et te donne le lien de fusion.
      </p>}
      {tableMissing && <p className="error" style={{ marginBottom: 14 }}>La table « pilotage » n&apos;existe pas encore : lance le SQL du lot 21 dans Supabase, puis recharge.</p>}
      {msg && <p className="info" style={{ marginBottom: 14 }}>{msg}</p>}

      <div className="pilot-progress" aria-label="Avancement">
        <div style={{ width: `${Math.round((filled / total) * 100)}%` }} />
      </div>
      <p className="hint" style={{ margin: "6px 0 22px" }}>{filled} réponses sur {total}</p>

      <h2 className="pilot-h">Prochaines actions</h2>
      <div className="pilot-lots">
        {LOTS.map((lot) => {
          const s = lotState(lot, answers);
          return (
            <div key={lot.key} className={`pilot-lot is-${s.status}`}>
              <div className="pilot-lot-head">
                <strong>{lot.label}</strong>
                <span className={`pilot-badge is-${s.status}`}>{BADGE[s.status]}</span>
              </div>
              <p className="muted">{lot.summary}</p>
              {s.missing.length > 0 && s.status !== "deploye" && <p className="hint">Il manque : {s.missing.join(" · ")}</p>}
              <div className="row-actions" style={{ flexWrap: "wrap", marginTop: 10 }}>
                {(s.status === "pret" || s.status === "lance") && (
                  <button className="btn" onClick={() => void copy(lot.prompt(answers))}>Copier la consigne pour Claude</button>
                )}
                {s.status === "pret" && <button className="btn-ghost" onClick={() => void save(`lot_${lot.key}`, { answer: "lance" })}>Marquer « en cours »</button>}
                {(s.status === "lance" || s.status === "pret") && <button className="btn-ghost" onClick={() => void save(`lot_${lot.key}`, { answer: "deploye" })}>Marquer « déployé »</button>}
                {s.status === "deploye" && <button className="btn-ghost" onClick={() => void save(`lot_${lot.key}`, { answer: null })}>Rouvrir</button>}
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="pilot-h">{compact ? "En attente de toi" : "Décisions à trancher"}</h2>
      {(compact ? DECISIONS.filter((d) => !a(d.key)) : DECISIONS).map(renderDecision)}
      <p className="hint">★ = recommandation de l&apos;agent.</p>

      {!compact && <h2 className="pilot-h">À fournir</h2>}
      {(compact ? NEEDS.filter((n) => !a(n.key)) : NEEDS).map(renderNeed)}
      {compact && answeredCount > 0 && (
        <details style={{ marginTop: 18 }}>
          <summary className="hint" style={{ cursor: "pointer" }}>Déjà tranché ou fourni ({answeredCount}) : modifier une réponse</summary>
          {DECISIONS.filter((d) => a(d.key)).map(renderDecision)}
          {NEEDS.filter((n) => a(n.key)).map(renderNeed)}
        </details>
      )}

      {!compact && <h2 className="pilot-h">Livrables à valider</h2>}
      {!compact && DELIVERABLES.map((d) => (
        <div className="panel pilot-card" key={d.key}>
          <p><strong>{d.agent}</strong> : {d.title}</p>
          <p className="hint">{d.summary}</p>
          <div className="admin-filters" style={{ marginTop: 8 }}>
            {[["valide", "Validé"], ["modifier", "À modifier"]].map(([v, l]) => (
              <button key={v} className={`chip${a(d.key) === v ? " is-selected" : ""}`} onClick={() => void save(d.key, { answer: a(d.key) === v ? null : v })}>{l}</button>
            ))}
          </div>
          <input className="admin-search" style={{ width: "100%", marginTop: 8 }} placeholder="Ce qu'il faut changer (facultatif)" maxLength={2000} value={answers[d.key]?.note ?? ""} onChange={(e) => typing(d.key, "note", e.target.value)} />
          {saved === d.key && <span className="hint"> Enregistré ✓</span>}
        </div>
      ))}
    </>
  );
}
