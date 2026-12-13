"use client";

import { useRef, useState } from "react";
import Digger from "@/app/digger/[username]/Digger";
import { parseSellerUsername } from "@/lib/discogs-url";
import { useT } from "@/lib/i18n";

type Known = { name: string; seller: string };
const STYLES = ["House", "Techno", "Disco", "Funk / Soul", "Jazz", "Hip Hop", "Electronic"];
const PER_CRATE = 4;

/**
 * Radio de bacs : on choisit plusieurs bacs (et un genre si on veut), la lecture enchaîne les disques de bac en bac
 * sans autre action. Un seul lecteur reste en place : seule la liste du bac change.
 */
export default function RadioClient({ known, configured, initial }: { known: Known[]; configured: boolean; initial: { bacs: string[]; style: string; n: number } }) {
  const t = useT();
  const [picked, setPicked] = useState<string[]>(initial.bacs.length > 0 ? initial.bacs : known.slice(0, 5).map((k) => k.seller));
  const [typed, setTyped] = useState("");
  const [more, setMore] = useState(known.length === 0);
  const [style, setStyle] = useState(initial.style);
  const n = initial.n || PER_CRATE;
  const [running, setRunning] = useState(initial.bacs.length > 0);
  const [idx, setIdx] = useState(0);
  const [records, setRecords] = useState(0);
  const [crates, setCrates] = useState(1);
  const [stopped, setStopped] = useState<string | null>(null);
  const fails = useRef(0);

  const add = (seller: string) => setPicked((p) => (p.some((x) => x.toLowerCase() === seller.toLowerCase()) || p.length >= 8 ? p : [...p, seller]));
  const toggle = (seller: string) => setPicked((p) => (p.some((x) => x.toLowerCase() === seller.toLowerCase()) ? p.filter((x) => x.toLowerCase() !== seller.toLowerCase()) : p.length >= 8 ? p : [...p, seller]));
  function addTyped() {
    const s = parseSellerUsername(typed);
    if (s) add(s);
    setTyped("");
  }

  function launch() {
    const params = new URLSearchParams({ bacs: picked.join(","), n: String(n) });
    if (style.trim()) params.set("style", style.trim());
    window.history.replaceState(null, "", `/radio?${params}`);
    fails.current = 0;
    setIdx(0); setRecords(0); setCrates(1); setStopped(null);
    setRunning(true);
  }
  function stop() {
    setRunning(false);
    window.history.replaceState(null, "", "/radio");
  }

  const onNext = (reason: "played" | "error") => {
    fails.current = reason === "error" ? fails.current + 1 : 0;
    if (fails.current >= picked.length) {
      setStopped(t("Aucun de ces bacs n'est lisible pour le moment (vendeur introuvable, inventaire vide ou privé).", "None of these crates is playable right now (seller not found, empty or private inventory)."));
      setRunning(false);
      return;
    }
    setIdx((i) => (i + 1) % picked.length);
    setCrates((c) => c + 1);
  };

  if (running && picked.length > 0) {
    return (
      <div className="radio-run">
        <div className="radio-bar" role="status">
          <strong>📻 {t("Radio", "Radio")}</strong>
          <span>{t("Bac", "Crate")} {(idx % picked.length) + 1}/{picked.length} · {picked[idx % picked.length]}</span>
          <span data-testid="radio-count">{records} {t("disques enchaînés", "records played")} · {crates} {t("bacs", "crates")}</span>
          {style.trim() && <span className="chip is-selected">{style.trim()}</span>}
          <button className="btn-ghost" onClick={() => onNext("played")}>{t("Bac suivant", "Next crate")}</button>
          <button className="btn-ghost" onClick={stop}>{t("Arrêter", "Stop")}</button>
        </div>
        <Digger username={picked[idx % picked.length]} configured={configured} initialStyle={style.trim() || null} radio={{ perCrate: picked.length > 1 ? n : 9999, onNext, onRecord: () => setRecords((r) => r + 1) }} />
      </div>
    );
  }

  const pickedLower = picked.map((x) => x.toLowerCase());
  return (
    <div className="radio-setup radio-page">
      <h1 className="display">{t("Radio de bacs", "Crate radio")}</h1>
      <p className="sub">{t("Un clic : les disques s'enchaînent de bac en bac, sans rien toucher.", "One click: records chain from crate to crate, hands-free.")}</p>
      {stopped && <p className="error">{stopped}</p>}

      <h2 className="pilot-h">{t("Quel style ?", "Which style?")}</h2>
      <div className="admin-filters">
        <button className={`chip${style === "" ? " is-selected" : ""}`} onClick={() => setStyle("")}>{t("Tous", "All")}</button>
        {STYLES.map((s) => <button key={s} className={`chip${style === s ? " is-selected" : ""}`} onClick={() => setStyle(s)}>{s}</button>)}
      </div>

      <div style={{ marginTop: 22 }}>
        <button className="btn" onClick={launch} disabled={picked.length === 0 || !configured}>📻 {t("Lancer la radio", "Start the radio")}</button>
        {!configured && <p className="hint">{t("Le Digger n'est pas encore activé sur ce site.", "Digger is not enabled on this site yet.")}</p>}
        {picked.length === 0 && <p className="hint">{t("Ajoute au moins un bac ci-dessous.", "Add at least one crate below.")}</p>}
      </div>

      <button className="btn-ghost" style={{ marginTop: 22 }} onClick={() => setMore((v) => !v)} aria-expanded={more}>
        {t("Choisir les bacs", "Choose crates")} ({picked.length}) {more ? "▴" : "▾"}
      </button>
      {more && (
        <div className="radio-more">
          <div className="admin-filters">
            {known.map((k) => (
              <button key={k.seller} className={`chip${pickedLower.includes(k.seller.toLowerCase()) ? " is-selected" : ""}`} onClick={() => toggle(k.seller)}>{k.name}</button>
            ))}
            {picked.filter((x) => !known.some((k) => k.seller.toLowerCase() === x.toLowerCase())).map((x) => (
              <button key={x} className="chip is-selected" onClick={() => toggle(x)}>{x} ✕</button>
            ))}
          </div>
          <form className="radio-add" onSubmit={(e) => { e.preventDefault(); addTyped(); }}>
            <input className="admin-search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("Autre bac : nom du vendeur ou lien Discogs", "Another crate: seller name or Discogs link")} aria-label={t("Vendeur Discogs", "Discogs seller")} />
            <button className="btn-ghost" type="submit" disabled={!parseSellerUsername(typed)}>{t("Ajouter", "Add")}</button>
          </form>
        </div>
      )}
    </div>
  );
}
