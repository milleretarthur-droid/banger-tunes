"use client";

import { useRef, useState } from "react";
import Digger from "@/app/bac/[username]/Digger";
import { parseSellerUsername } from "@/lib/discogs-url";
import { useT } from "@/lib/i18n";

type Known = { name: string; seller: string };
const SIZES = [3, 4, 5, 10];

/**
 * Radio de bacs : on choisit plusieurs bacs (et un genre si on veut), la lecture enchaîne les disques de bac en bac
 * sans autre action. Un seul lecteur reste en place : seule la liste du bac change.
 */
export default function RadioClient({ known, configured, initial }: { known: Known[]; configured: boolean; initial: { bacs: string[]; style: string; n: number } }) {
  const t = useT();
  const [picked, setPicked] = useState<string[]>(initial.bacs);
  const [typed, setTyped] = useState("");
  const [style, setStyle] = useState(initial.style);
  const [n, setN] = useState(initial.n);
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

  return (
    <div className="radio-setup radio-page">
      <h1 className="display">{t("Radio de bacs", "Crate radio")}</h1>
      <p className="sub">{t("Choisis plusieurs bacs : les disques s'enchaînent de bac en bac, sans rien toucher après le premier ▶. Ajoute un genre pour ne garder que ce style.", "Pick several crates: records chain from crate to crate, hands-free after the first ▶. Add a genre to keep only that style.")}</p>
      {stopped && <p className="error">{stopped}</p>}

      {known.length > 0 && (
        <>
          <h2 className="pilot-h">{t("Bacs du site", "Crates on the site")}</h2>
          <div className="admin-filters">
            {known.map((k) => (
              <button key={k.seller} className={`chip${picked.some((x) => x.toLowerCase() === k.seller.toLowerCase()) ? " is-selected" : ""}`} onClick={() => toggle(k.seller)}>{k.name}</button>
            ))}
          </div>
        </>
      )}

      <h2 className="pilot-h">{t("Ajouter un bac Discogs", "Add a Discogs crate")}</h2>
      <form className="radio-add" onSubmit={(e) => { e.preventDefault(); addTyped(); }}>
        <input className="admin-search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("Nom du vendeur ou lien Discogs", "Seller name or Discogs link")} aria-label={t("Vendeur Discogs", "Discogs seller")} />
        <button className="btn-ghost" type="submit" disabled={!parseSellerUsername(typed)}>{t("Ajouter", "Add")}</button>
      </form>

      <h2 className="pilot-h">{t("Ta radio", "Your radio")} ({picked.length}/8)</h2>
      {picked.length === 0 ? <p className="hint">{t("Aucun bac choisi. Pour enchaîner au moins 3 bacs, ajoutes-en 3.", "No crate picked. To chain at least 3 crates, add 3.")}</p> : (
        <ol className="radio-list">
          {picked.map((s) => (
            <li key={s}><span>{s}</span><button className="chip chip-clear" onClick={() => toggle(s)} aria-label={`${t("Retirer", "Remove")} ${s}`}>✕</button></li>
          ))}
        </ol>
      )}

      <div className="radio-opts">
        <label>
          <span className="hint">{t("Genre ou style (facultatif, ex. House, Disco)", "Genre or style (optional, e.g. House, Disco)")}</span>
          <input className="admin-search" value={style} maxLength={40} onChange={(e) => setStyle(e.target.value)} />
        </label>
        <div>
          <span className="hint">{t("Disques écoutés par bac", "Records per crate")}</span>
          <div className="admin-filters">
            {SIZES.map((s) => <button key={s} className={`chip${n === s ? " is-selected" : ""}`} onClick={() => setN(s)}>{s}</button>)}
          </div>
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        <button className="btn" onClick={launch} disabled={picked.length === 0 || !configured}>📻 {t("Lancer la radio", "Start the radio")}</button>
        {!configured && <p className="hint">{t("Le Digger n'est pas encore activé sur ce site.", "Digger is not enabled on this site yet.")}</p>}
      </div>
    </div>
  );
}
