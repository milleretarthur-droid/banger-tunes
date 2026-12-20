"use client";

import BackButton from "@/components/BackButton";
import { RadioIcon } from "@/components/Icons";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import Digger, { type DiggerSnap } from "@/app/digger/[username]/Digger";
import { useBackgroundDigger, type ParkedApi, type ParkedInfo } from "@/components/BackgroundDigger";
import { parseSellerUsername } from "@/lib/discogs-url";
import { useT } from "@/lib/i18n";

type Known = { name: string; seller: string };
const STYLES = ["House", "Techno", "Disco", "Funk / Soul", "Jazz", "Hip Hop", "Electronic"];
const PER_CRATE = 4;

/** État de la radio, repris quand on revient sur la page ou qu'elle continue en arrière-plan. */
type RadioSnap = { picked: string[]; style: string; idx: number; records: number; crates: number; digger: DiggerSnap | null };

/**
 * Radio de bacs : on choisit plusieurs bacs (et un genre si on veut), la lecture enchaîne les disques de bac en bac
 * sans autre action. Un seul lecteur reste en place : seule la liste du bac change.
 */
export default function RadioClient({ known, configured, initial, background = false, snapshot, snapOut, apiRef, onInfo }: {
  known: Known[]; configured: boolean; initial: { bacs: string[]; style: string; n: number };
  background?: boolean; snapshot?: RadioSnap | null; snapOut?: MutableRefObject<(() => unknown) | null>;
  apiRef?: MutableRefObject<ParkedApi | null>; onInfo?: (i: ParkedInfo) => void;
}) {
  const t = useT();
  const host = useBackgroundDigger();
  const snap0Ref = useRef<RadioSnap | null | undefined>(undefined);
  if (snap0Ref.current === undefined) snap0Ref.current = snapshot ?? ((!background ? (host?.peek("radio")?.snapOut.current?.() as RadioSnap | undefined) : undefined) ?? null);
  const snap0 = snap0Ref.current;
  const [picked, setPicked] = useState<string[]>(snap0?.picked ?? (initial.bacs.length > 0 ? initial.bacs : known.slice(0, 5).map((k) => k.seller)));
  const [typed, setTyped] = useState("");
  const [more, setMore] = useState(known.length === 0);
  const [style, setStyle] = useState(snap0?.style ?? initial.style);
  const n = initial.n || PER_CRATE;
  const [running, setRunning] = useState(Boolean(snap0) || initial.bacs.length > 0);
  const [idx, setIdx] = useState(snap0?.idx ?? 0);
  const [records, setRecords] = useState(snap0?.records ?? 0);
  const [crates, setCrates] = useState(snap0?.crates ?? 1);
  const [stopped, setStopped] = useState<string | null>(null);
  const fails = useRef(0);
  const diggerSnap = useRef<(() => unknown) | null>(null);
  const getSnap = (): RadioSnap => ({ picked, style, idx, records, crates, digger: (diggerSnap.current?.() as DiggerSnap | undefined) ?? null });
  const ownSnap = useRef<(() => unknown) | null>(null);
  const snapRef = snapOut ?? ownSnap;
  snapRef.current = getSnap;
  const hostRef = useRef(host);
  hostRef.current = host;
  const runningRef = useRef(running);
  runningRef.current = running;
  useEffect(() => {
    if (background) return;
    if (hostRef.current?.peek("radio")) hostRef.current.release("radio");
    else hostRef.current?.releaseOthers("radio");
    return () => {
      const snap = ownSnap.current?.() as RadioSnap | undefined;
      if (!runningRef.current || !snap?.digger?.playing || !snap.digger.videoId) return;
      const frozen = snap;
      hostRef.current?.park({
        key: "radio",
        label: "Radio",
        href: "/radio",
        snapOut: { current: () => frozen },
        render: (l) => <RadioClient known={known} configured={configured} initial={initial} background snapshot={frozen} snapOut={l.snapOut} apiRef={l.apiRef} onInfo={l.onInfo} />,
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [background]);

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

  if (running && picked.length > 0 && background) {
    return <Digger username={picked[idx % picked.length]} configured={configured} initialStyle={style.trim() || null} background snapshot={snap0?.digger ?? null} snapOut={diggerSnap} apiRef={apiRef} onInfo={onInfo} radio={{ perCrate: picked.length > 1 ? n : 9999, onNext, onRecord: () => setRecords((r) => r + 1) }} />;
  }
  if (running && picked.length > 0) {
    return (
      <div className="radio-run">
        <div className="radio-bar" role="status">
          <strong><RadioIcon /> {t("Radio", "Radio")}</strong>
          <span>{t("Bac", "Crate")} {(idx % picked.length) + 1}/{picked.length} · {picked[idx % picked.length]}</span>
          <span data-testid="radio-count">{records} {t("disques enchaînés", "records played")} · {crates} {t("bacs", "crates")}</span>
          {style.trim() && <span className="chip is-selected">{style.trim()}</span>}
          <button className="btn-ghost" onClick={() => onNext("played")}>{t("Bac suivant", "Next crate")}</button>
          <button className="btn-ghost" onClick={stop}>{t("Arrêter", "Stop")}</button>
        </div>
        <Digger username={picked[idx % picked.length]} configured={configured} initialStyle={style.trim() || null} snapshot={snap0?.digger ?? null} snapOut={diggerSnap} radio={{ perCrate: picked.length > 1 ? n : 9999, onNext, onRecord: () => setRecords((r) => r + 1) }} />
      </div>
    );
  }

  const pickedLower = picked.map((x) => x.toLowerCase());
  return (
    <div className="radio-setup radio-page">
      <BackButton fallback="/" />
      <h1 className="display">{t("Radio de bacs", "Crate radio")}</h1>
      <p className="sub">{t("Un clic : les disques s'enchaînent de bac en bac, sans rien toucher.", "One click: records chain from crate to crate, hands-free.")}</p>
      {stopped && <p className="error">{stopped}</p>}

      <h2 className="pilot-h">{t("Quel style ?", "Which style?")}</h2>
      <div className="admin-filters">
        <button className={`chip${style === "" ? " is-selected" : ""}`} onClick={() => setStyle("")}>{t("Tous", "All")}</button>
        {STYLES.map((s) => <button key={s} className={`chip${style === s ? " is-selected" : ""}`} aria-pressed={style === s} onClick={() => setStyle(s)}>{s}</button>)}
      </div>

      <div className="radio-summary">
        <div>
          <div className="mono-label">{t("Sélection", "Selection")}</div>
          <strong>{picked.length} {picked.length > 1 ? t("bacs sélectionnés", "crates selected") : t("bac sélectionné", "crate selected")}</strong>
          {picked.length === 0 && <p className="hint" style={{ margin: "4px 0 0" }}>{t("Ajoute au moins un bac.", "Add at least one crate.")}</p>}
        </div>
        <button className="btn-ghost" onClick={() => setMore((v) => !v)} aria-expanded={more}>
          {more ? t("Fermer", "Close") : t("Choisir", "Choose")}
        </button>
      </div>
      {more && (
        <div className="radio-more">
          <div className="admin-filters">
            {known.map((k) => (
              <button key={k.seller} className={`chip${pickedLower.includes(k.seller.toLowerCase()) ? " is-selected" : ""}`} aria-pressed={pickedLower.includes(k.seller.toLowerCase())} onClick={() => toggle(k.seller)}>{pickedLower.includes(k.seller.toLowerCase()) ? "✓ " : ""}{k.name}</button>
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
      <div className="radio-launch">
        <button className="btn" onClick={launch} disabled={picked.length === 0 || !configured}><RadioIcon /> {t("Lancer la radio", "Start the radio")}</button>
        {!configured && <p className="hint">{t("Le Digger n'est pas encore activé sur ce site.", "Digger is not enabled on this site yet.")}</p>}
      </div>
    </div>
  );
}
