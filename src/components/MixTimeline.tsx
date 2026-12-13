"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLang, useT } from "@/lib/i18n";
import { formatPrice } from "@/lib/format";
import { ConsentGate } from "@/lib/consent";
import type { BacRecord } from "@/app/mes-mixes/[slug]/ImportBac";
import { formatTimestamp, mixEmbedUrl, parseTimestamp, PLATFORM_LABEL } from "@/lib/mixes";
import type { Mix, MixTrack } from "@/lib/types";

export const MAX_LANES = 30;
const BLOCK_SECONDS = 240; // largeur visuelle d'un disque sur la piste
const SNAP = 5;
const MIN_SEGMENT = 15; // durée minimale d'un disque sur la piste

/** Piste d'un disque : sa piste enregistrée, ou la piste 1 s'il a seulement une heure de passage (saisie à l'ancienne). */
export const laneOf = (tk: MixTrack): number | null => (tk.start_seconds == null ? null : tk.lane ?? 1);

/**
 * Piste libre pour un disque posé en `spot` : la piste visée si rien ne s'y chevauche, sinon la première piste
 * libre (une nouvelle piste apparaît toute seule, jusqu'à MAX_LANES). `ignoreId` = le disque qu'on déplace.
 */
function freeSpot(list: MixTrack[], spot: Spot, ignoreId: string | null, len: number): Spot {
  const end = spot.start + len;
  const clash = (lane: number) =>
    list.some((x) => {
      if (x.id === ignoreId || x.start_seconds == null || laneOf(x) !== lane) return false;
      const xe = x.end_seconds ?? x.start_seconds + BLOCK_SECONDS;
      return x.start_seconds < end && xe > spot.start;
    });
  if (!clash(spot.lane)) return spot;
  for (let n = 1; n <= MAX_LANES; n++) if (!clash(n)) return { ...spot, lane: n };
  return spot;
}

/** Première piste vide, sinon une nouvelle piste à la suite (jusqu'à MAX_LANES). */
function newLane(list: MixTrack[]): number {
  const used = new Set(list.filter((x) => x.start_seconds != null).map((x) => laneOf(x) as number));
  const top = Math.max(0, ...used);
  for (let n = 1; n <= top; n++) if (!used.has(n)) return n;
  return Math.min(top + 1, MAX_LANES);
}

const loaded = new Map<string, Promise<void>>();
function loadScript(src: string): Promise<void> {
  let p = loaded.get(src);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("script"));
      document.head.appendChild(s);
    });
    loaded.set(src, p);
  }
  return p;
}

type Src = { kind: "track"; id: string; fromBlock: boolean } | { kind: "crate"; rec: BacRecord };
type Drag = { src: Src; label: string; offset: number; x: number; y: number; startX: number; startY: number };
type Spot = { lane: number; start: number };

export type CrateProps = {
  seller: string;
  setSeller: (v: string) => void;
  onLoad: () => void;
  loading: boolean;
  progress: string;
  error: string | null;
  items: BacRecord[];
  /** Vendeur enregistré dans le profil du DJ (null si aucun). */
  profileSeller: string | null;
  onSaveProfile: () => void;
};

const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Préview du mix + pistes 1, 2, 3… : on glisse les disques depuis « Disques à placer » sur une piste,
 * à l'endroit du mix où ils passent. Fonctionne à la souris et au doigt (événements pointeur).
 */
export default function MixTimeline({
  mix,
  tracks,
  onPlace,
  onResize,
  onDropCrate,
  onEdit,
  onMode,
  onDelete,
  onSave,
  djKind,
  crate,
}: {
  mix: Mix;
  tracks: MixTrack[];
  /** Place un disque déjà dans le mix (piste + heure), ou le retire de la timeline (null). */
  onPlace: (tk: MixTrack, spot: Spot | null) => Promise<void>;
  /** Change le début et la fin d'un disque placé sur une piste. */
  onResize: (tk: MixTrack, range: { start: number; end: number }) => Promise<void>;
  /** Dépose un disque du bac directement sur une piste : il est créé dans le mix à cet endroit. */
  onDropCrate: (rec: BacRecord, spot: Spot) => Promise<void>;
  onSort?: () => Promise<void>;
  /** Modifie un disque (heures, vendu…). */
  onEdit: (tk: MixTrack, patch: Partial<MixTrack>) => Promise<void>;
  /** Change le mode de vente d'un disque. */
  onMode: (tk: MixTrack, mode: MixTrack["sale_mode"]) => Promise<void>;
  /** Supprime un disque du mix. */
  onDelete: (id: string) => Promise<void>;
  /** Enregistre le mix (relit les disques depuis la base et confirme). */
  onSave: () => Promise<void>;
  djKind: "dj" | "store";
  crate: CrateProps;
}) {
  const t = useT();
  const lang = useLang();
  const [q, setQ] = useState("");
  const [extraLanes, setExtraLanes] = useState(2);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hover, setHover] = useState<Spot | null>(null);
  const [laneDrag, setLaneDrag] = useState<{ from: number; over: number | null } | null>(null);
  const laneDragRef = useRef(laneDrag);
  laneDragRef.current = laneDrag;
  const [resize, setResize] = useState<{ id: string; edge: "start" | "end"; start: number; end: number } | null>(null);
  const resizeRef = useRef(resize);
  resizeRef.current = resize;
  const [ytStart, setYtStart] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const laneRefs = useRef<(HTMLDivElement | null)[]>([]);
  const trayRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const widgetRef = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;

  const placed = tracks.filter((x) => laneOf(x) != null);
  const tray = tracks.filter((x) => laneOf(x) == null);
  const maxLane = placed.reduce((m, x) => Math.max(m, laneOf(x) ?? 1), 1);
  const laneCount = Math.min(MAX_LANES, Math.max(maxLane, extraLanes));
  const endOf = (x: MixTrack) => x.end_seconds ?? (x.start_seconds ?? 0) + BLOCK_SECONDS;
  const maxStart = placed.reduce((m, x) => Math.max(m, endOf(x) - BLOCK_SECONDS), 0);
  const base = mix.duration_minutes ? mix.duration_minutes * 60 : 3600;
  const total = Math.max(base, maxStart + BLOCK_SECONDS);
  const step = total <= 1800 ? 300 : total <= 7200 ? 600 : 1800;
  const ticks = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step);

  const used = useMemo(() => new Set(tracks.map((x) => x.discogs_url).filter((u): u is string => Boolean(u))), [tracks]);
  const visibleCrate = useMemo(() => {
    const needle = norm(q.trim());
    const list = needle ? crate.items.filter((r) => norm(`${r.artist} ${r.title}`).includes(needle)) : crate.items;
    return list;
  }, [crate.items, q]);

  const src = mixEmbedUrl(mix.platform, mix.url, mix.platform === "youtube" && ytStart != null ? { start: ytStart, autoplay: true } : {});

  async function seek(seconds: number) {
    if (mix.platform === "youtube") return setYtStart(seconds);
    const frame = frameRef.current;
    if (!frame) return;
    try {
      if (mix.platform === "mixcloud") {
        await loadScript("https://widget.mixcloud.com/media/js/widgetApi.js");
        widgetRef.current ??= (window as any).Mixcloud.PlayerWidget(frame); // eslint-disable-line @typescript-eslint/no-explicit-any
        await widgetRef.current.ready;
        await widgetRef.current.seek(seconds);
        await widgetRef.current.play();
      } else {
        await loadScript("https://w.soundcloud.com/player/api.js");
        const SC = (window as any).SC; // eslint-disable-line @typescript-eslint/no-explicit-any
        if (!widgetRef.current) {
          const w = SC.Widget(frame);
          widgetRef.current = w;
          await new Promise<void>((resolve) => {
            w.bind(SC.Widget.Events.READY, () => resolve());
            setTimeout(resolve, 1500);
          });
        }
        widgetRef.current.seekTo(seconds * 1000);
        widgetRef.current.play();
      }
    } catch {
      /* lecteur indisponible : on peut toujours se placer à la main */
    }
  }

  /** Piste et heure sous le pointeur (null si le pointeur n'est sur aucune piste). */
  const spotAt = useCallback(
    (clientX: number, clientY: number, offset: number): Spot | null => {
      for (let i = 0; i < laneCount; i++) {
        const el = laneRefs.current[i];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (clientY >= r.top && clientY <= r.bottom && clientX >= r.left - 30 && clientX <= r.right + 30) {
          const raw = ((clientX - offset - r.left) / r.width) * total;
          return { lane: i + 1, start: Math.round(Math.min(Math.max(raw, 0), total - SNAP) / SNAP) * SNAP };
        }
      }
      return null;
    },
    [laneCount, total],
  );

  /** Les disques du bac sont glissés à la souris, ou au doigt par la poignée ⠿ (le reste de la liste défile). */
  function begin(e: React.PointerEvent, source: Src, label: string) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (e.pointerType !== "mouse" && source.kind === "crate" && !(e.target as HTMLElement).closest(".tl-handle")) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const offset = source.kind === "track" && source.fromBlock ? e.clientX - rect.left : 0;
    setDrag({ src: source, label, offset, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
  }

  /** Poignées gauche et droite d'un disque : règlent son début et sa fin. */
  function beginResize(e: React.PointerEvent, tk: MixTrack, edge: "start" | "end") {
    e.stopPropagation();
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const start = tk.start_seconds ?? 0;
    setResize({ id: tk.id, edge, start, end: Math.min(endOf(tk), total) });
  }

  const resizing = resize !== null;
  useEffect(() => {
    if (!resizing) return;
    const secondsAt = (clientX: number, lane: number) => {
      const el = laneRefs.current[lane - 1];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return Math.round(Math.min(Math.max(((clientX - r.left) / r.width) * total, 0), total) / SNAP) * SNAP;
    };
    const laneFor = (id: string) => laneOf(tracks.find((x) => x.id === id) as MixTrack) ?? 1;
    const move = (e: PointerEvent) =>
      setResize((cur) => {
        if (!cur) return cur;
        const sec = secondsAt(e.clientX, laneFor(cur.id));
        if (sec === null) return cur;
        return cur.edge === "start" ? { ...cur, start: Math.min(sec, cur.end - MIN_SEGMENT) } : { ...cur, end: Math.max(sec, cur.start + MIN_SEGMENT) };
      });
    const up = () => {
      const cur = resizeRef.current;
      setResize(null);
      const tk = cur && tracks.find((x) => x.id === cur.id);
      if (cur && tk && (cur.start !== tk.start_seconds || cur.end !== endOf(tk))) void onResize(tk, { start: Math.max(cur.start, 0), end: cur.end });
    };
    const cancel = () => setResize(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [resizing, tracks, total, onResize]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = useCallback(
    (clientX: number, clientY: number) => {
      const d = dragRef.current;
      setDrag(null);
      setHover(null);
      if (!d) return;
      const moved = Math.hypot(clientX - d.startX, clientY - d.startY) > 5;
      const spot = spotAt(clientX, clientY, d.offset);
      if (d.src.kind === "crate") {
        if (moved && spot) {
          // Chaque disque ajouté au mix a sa propre piste : posé sur une piste déjà occupée, il ouvre une nouvelle piste.
          const occupied = tracks.some((x) => x.start_seconds != null && laneOf(x) === spot.lane);
          void onDropCrate(d.src.rec, occupied ? { ...spot, lane: newLane(tracks) } : spot);
        }
        return;
      }
      const id = d.src.id;
      const tk = tracks.find((x) => x.id === id);
      if (!tk) return;
      if (!moved) {
        setSelectedId(tk.id);
        setTimeError(null);
        if (d.src.fromBlock && tk.start_seconds != null) void seek(tk.start_seconds);
        return;
      }
      if (spot) {
        const len = tk.end_seconds != null && tk.start_seconds != null ? tk.end_seconds - tk.start_seconds : BLOCK_SECONDS;
        return void onPlace(tk, freeSpot(tracks, spot, tk.id, len));
      }
      const tr = trayRef.current?.getBoundingClientRect();
      if (d.src.fromBlock && tr && clientY >= tr.top && clientY <= tr.bottom && clientX >= tr.left && clientX <= tr.right) void onPlace(tk, null);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tracks, spotAt, onPlace, onDropCrate],
  );

  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      setDrag((cur) => (cur ? { ...cur, x: e.clientX, y: e.clientY } : cur));
      setHover(d ? spotAt(e.clientX, e.clientY, d.offset) : null);
    };
    const up = (e: PointerEvent) => finish(e.clientX, e.clientY);
    const cancel = () => {
      setDrag(null);
      setHover(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [dragging, finish, spotAt]);

  const laneEmpty = (n: number) => !placed.some((x) => (laneOf(x) ?? 1) === n);
  const draggingId = drag?.src.kind === "track" ? drag.src.id : null;


  const selected = selectedId ? tracks.find((x) => x.id === selectedId) ?? null : null;
  /** Début ou fin saisis à la main dans l'éditeur du disque sélectionné. */
  async function commitTime(tk: MixTrack, edge: "start" | "end", raw: string) {
    const v = parseTimestamp(raw);
    if (v === undefined) return setTimeError(t("Heure invalide : écris par exemple 12:30 ou 1:02:10.", "Invalid time: write for example 12:30 or 1:02:10."));
    setTimeError(null);
    if (edge === "start") {
      if (v === null) return;
      if (tk.start_seconds == null) return void onPlace(tk, freeSpot(tracks, { lane: newLane(tracks), start: v }, tk.id, BLOCK_SECONDS));
      const end = tk.end_seconds != null && tk.end_seconds <= v ? null : tk.end_seconds;
      return void onEdit(tk, { start_seconds: v, end_seconds: end ?? null });
    }
    if (tk.start_seconds == null) return setTimeError(t("Place d'abord le disque (heure de début), puis règle sa fin.", "First place the record (start time), then set its end."));
    if (v !== null && v <= tk.start_seconds) return setTimeError(t("La fin doit être après le début.", "The end must be after the start."));
    void onEdit(tk, { end_seconds: v });
  }

  /** « + » : ajoute le disque à la suite du mix, sur une nouvelle piste (une piste par disque). */
  function quickAdd(rec: BacRecord) {
    const end = placed.reduce((m, x) => Math.max(m, endOf(x)), 0);
    void onDropCrate(rec, { lane: newLane(tracks), start: Math.min(end, Math.max(total - SNAP, 0)) });
  }

  /** Permute deux pistes (tous leurs disques changent de piste) : on glisse le nom d'une piste sur une autre. */
  async function swapLanes(a: number, b: number) {
    if (a === b) return;
    const moves = placed.filter((x) => laneOf(x) === a || laneOf(x) === b).map((x) => onPlace(x, { lane: laneOf(x) === a ? b : a, start: x.start_seconds ?? 0 }));
    await Promise.all(moves);
  }

  const laneAt = (clientY: number): number | null => {
    for (let i = 0; i < laneCount; i++) {
      const r = laneRefs.current[i]?.getBoundingClientRect();
      if (r && clientY >= r.top - 4 && clientY <= r.bottom + 4) return i + 1;
    }
    return null;
  };

  function beginLaneDrag(e: React.PointerEvent, n: number) {
    e.preventDefault();
    setLaneDrag({ from: n, over: n });
  }

  const laneDragging = laneDrag !== null;
  useEffect(() => {
    if (!laneDragging) return;
    const move = (e: PointerEvent) => setLaneDrag((cur) => (cur ? { ...cur, over: laneAt(e.clientY) } : cur));
    const up = (e: PointerEvent) => {
      const cur = laneDragRef.current;
      setLaneDrag(null);
      const target = laneAt(e.clientY);
      if (cur && target != null) void swapLanes(cur.from, target);
    };
    const cancel = () => setLaneDrag(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [laneDragging]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="tl">
      <div className={`tl-player mix-${mix.platform}`}>
        {src ? (
          <ConsentGate service={PLATFORM_LABEL[mix.platform]}><iframe key={ytStart ?? "start"} ref={frameRef} src={src} title={`${PLATFORM_LABEL[mix.platform]} — ${mix.title}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen /></ConsentGate>
        ) : (
          <p className="muted" style={{ padding: 16 }}>{t("Le lien du mix n'est plus valide : corrige-le plus haut pour voir la préview.", "The mix link is no longer valid: fix it above to see the preview.")}</p>
        )}
      </div>

      <p className="hint tl-summary">
        {placed.length} {t(placed.length > 1 ? "disques placés" : "disque placé", placed.length > 1 ? "records placed" : "record placed")} · {laneCount} {t(laneCount > 1 ? "pistes" : "piste", laneCount > 1 ? "tracks" : "track")}
      </p>
      {placed.length === 0 && (
        <div className="tl-empty">{t("Glisse un disque du bac sur une piste, ou touche « + » : chaque disque ajouté ouvre sa piste.", "Drag a record from your crate onto a track, or tap “+”: each record you add opens its own track.")}</div>
      )}
      <div className={`tl-scroll${dragging ? " is-dragging-any" : ""}`}>
        <div className="tl-row tl-axis">
          <span />
          <div className="tl-axis-track">
            {ticks.map((s) => (
              <span key={s} className="tl-tick" style={{ left: `${(s / total) * 100}%` }}>{formatTimestamp(s)}</span>
            ))}
          </div>
        </div>
        {Array.from({ length: laneCount }, (_, i) => i + 1).map((n) => (
          <div key={n} className="tl-row">
            <span className={`tl-lane-name is-grab${laneDrag?.from === n ? " is-lifted" : ""}`} onPointerDown={(e) => beginLaneDrag(e, n)} title={t("Glisse sur une autre piste pour permuter l'ordre des pistes", "Drag onto another track to swap their order")}>⠿ {t("Piste", "Track")} {n}</span>
            <div ref={(el) => { laneRefs.current[n - 1] = el; }} className={`tl-lane${hover?.lane === n || (laneDrag && laneDrag.over === n && laneDrag.from !== n) ? " is-hover" : ""}`}>
              {placed
                .filter((x) => (laneOf(x) ?? 1) === n)
                .map((tk) => {
                  const live = resize?.id === tk.id ? resize : null;
                  const start = live ? live.start : tk.start_seconds ?? 0;
                  const end = live ? live.end : Math.min(endOf(tk), Math.max(total, start + MIN_SEGMENT));
                  const w = Math.max(end - start, MIN_SEGMENT);
                  return (
                    <div
                      key={tk.id}
                      className={`tl-block${draggingId === tk.id ? " is-dragging" : ""}${tk.sold ? " is-sold" : ""}${selectedId === tk.id ? " is-selected" : ""}`}
                      style={{ left: `${(start / total) * 100}%`, width: `${(w / total) * 100}%` }}
                      onPointerDown={(e) => begin(e, { kind: "track", id: tk.id, fromBlock: true }, tk.title)}
                      title={`${formatTimestamp(start)} · ${tk.artist} — ${tk.title}`}
                    >
                      <span className="tl-handle-edge tl-handle-l" onPointerDown={(e) => beginResize(e, tk, "start")} title={t("Début du disque", "Record start")} />
                      <span className="tl-label"><b>{tk.title}</b> <small>{formatTimestamp(start)} → {formatTimestamp(end)}</small></span>
                      <span className="tl-handle-edge tl-handle-r" onPointerDown={(e) => beginResize(e, tk, "end")} title={t("Fin du disque", "Record end")} />
                    </div>
                  );
                })}
              {hover?.lane === n && drag && (
                <div className="tl-block tl-block-ghost" style={{ left: `${(hover.start / total) * 100}%`, width: `${(Math.min(BLOCK_SECONDS, total - hover.start) / total) * 100}%` }}>
                  <span className="tl-label"><small>{formatTimestamp(hover.start)}</small></span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {selected && (
        <div className="tl-edit" role="group" aria-label={`${t("Modifier", "Edit")} ${selected.title}`}>
          <div className="tl-edit-head">
            <div>
              <strong>{selected.title}</strong>
              <span className="muted"> · {selected.artist}{selected.price != null ? ` · ${formatPrice(selected.price, lang)}` : ""}</span>
            </div>
            <button type="button" className="btn-ghost btn-icon" onClick={() => setSelectedId(null)} aria-label={t("Fermer", "Close")}>✕</button>
          </div>
          <div className="tl-edit-fields">
            <label>
              <span className="hint">{t("Début", "Start")}</span>
              <input key={`s-${selected.id}-${selected.start_seconds}`} defaultValue={selected.start_seconds != null ? formatTimestamp(selected.start_seconds) : ""} placeholder="12:30" inputMode="numeric" maxLength={8}
                onBlur={(e) => { if (e.currentTarget.value !== (selected.start_seconds != null ? formatTimestamp(selected.start_seconds) : "")) void commitTime(selected, "start", e.currentTarget.value); }}
                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
            </label>
            <label>
              <span className="hint">{t("Fin", "End")}</span>
              <input key={`e-${selected.id}-${selected.end_seconds}-${selected.start_seconds}`} defaultValue={selected.end_seconds != null ? formatTimestamp(selected.end_seconds) : ""} placeholder={t("4 min par défaut", "default 4 min")} inputMode="numeric" maxLength={8} disabled={selected.start_seconds == null}
                onBlur={(e) => { if (e.currentTarget.value !== (selected.end_seconds != null ? formatTimestamp(selected.end_seconds) : "")) void commitTime(selected, "end", e.currentTarget.value); }}
                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
            </label>
            <label>
              <span className="hint">{t("Mode de vente", "Sale mode")}</span>
              <select className="mode-select" value={selected.sale_mode} onChange={(e) => void onMode(selected, e.target.value as MixTrack["sale_mode"])}>
                <option value="online">{t("En ligne", "Online")}</option>
                {(djKind === "store" || selected.sale_mode === "store") && <option value="store">{t("En magasin", "In store")}</option>}
                <option value="unreleased">Unreleased</option>
              </select>
            </label>
            <button type="button" className={`chip${selected.sold ? " is-selected" : ""}`} onClick={() => void onEdit(selected, { sold: !selected.sold })} aria-pressed={selected.sold}>
              {selected.sold ? t("Vendu", "Sold") : t("Disponible", "Available")}
            </button>
          </div>
          {timeError && <p className="error" style={{ margin: "8px 0 0" }}>{timeError}</p>}
          <div className="control-meta">
            {selected.start_seconds != null && (
              <button type="button" className="btn-ghost" onClick={() => void onPlace(selected, null)}>{t("Retirer de la piste", "Take off the track")}</button>
            )}
            <button type="button" className="btn-ghost" onClick={() => { if (window.confirm(t("Supprimer ce disque du mix ?", "Delete this record from the mix?"))) { setSelectedId(null); void onDelete(selected.id); } }}>{t("Supprimer le disque", "Delete the record")}</button>
          </div>
        </div>
      )}

      <div className="control-meta">
        <button type="button" className="chip" onClick={() => setExtraLanes(Math.min(MAX_LANES, laneCount + 1))} disabled={laneCount >= MAX_LANES}>
          + {t("Ajouter une piste", "Add a track")}
        </button>
        <button type="button" className="chip" onClick={() => setExtraLanes(Math.max(1, laneCount - 1))} disabled={laneCount <= 1 || !laneEmpty(laneCount)} title={t("Retire la dernière piste si elle est vide", "Removes the last track if it is empty")}>
          − {t("Retirer la dernière piste", "Remove the last track")}
        </button>
        <button type="button" className="btn" disabled={saving} onClick={() => { setSaving(true); void onSave().finally(() => setSaving(false)); }}>
          {saving ? t("Enregistrement…", "Saving…") : t("Enregistrer", "Save")}
        </button>
      </div>

      {tray.length > 0 && (
        <div ref={trayRef} className="tl-tray">
          <div className="tl-tray-head">{t("Déjà dans le mix, pas encore placés", "In the mix, not placed yet")} ({tray.length})</div>
          <div className="tl-tray-list">
            {tray.map((tk) => (
              <div key={tk.id} className={`tl-chip${selectedId === tk.id ? " is-selected" : ""}`} onPointerDown={(e) => begin(e, { kind: "track", id: tk.id, fromBlock: false }, tk.title)} title={`${tk.artist} — ${tk.title}`}>
                <strong>{tk.title}</strong>
                <span>{tk.artist}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="tl-crate">
        <div className="tl-tray-head">{t("Mon bac Discogs", "My Discogs crate")}</div>
        <div className="tl-crate-bar">
          <input
            value={crate.seller}
            onChange={(e) => crate.setSeller(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); crate.onLoad(); } }}
            placeholder={t("Lien de ta page vendeur Discogs ou nom de vendeur", "Your Discogs seller page link or seller name")}
            aria-label={t("Lien du bac Discogs", "Discogs crate link")}
          />
          <button type="button" className="btn" onClick={crate.onLoad} disabled={crate.loading}>
            {crate.loading ? `${t("Chargement", "Loading")} ${crate.progress}` : t("Charger", "Load")}
          </button>
        </div>
        {crate.seller.trim() && crate.profileSeller !== crate.seller.trim() && crate.items.length > 0 && (
          <button type="button" className="chip" style={{ marginTop: 8 }} onClick={crate.onSaveProfile}>{t("Enregistrer ce bac dans mon profil", "Save this crate in my profile")}</button>
        )}
        {crate.error && <p className="error" style={{ margin: "8px 0 0" }}>{crate.error}</p>}
        {crate.items.length > 0 && (
          <>
            <input className="tl-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Chercher un artiste ou un titre dans mon bac", "Search an artist or a title in my crate")} aria-label={t("Chercher dans mon bac", "Search my crate")} />
            <div className="tl-howto">
              <p className="tl-howto-title">{visibleCrate.length} / {crate.items.length} {t("disques dans ton bac. Comment les ajouter au mix ?", "records in your crate. How do you add them to the mix?")}</p>
              <ol>
                <li><b>{t("Sur ordinateur :", "On a computer:")}</b> {t("clique sur un disque, garde le bouton enfoncé et glisse-le sur une piste de la frise ci-dessus, à l'endroit où il passe.", "click a record, keep the button pressed and drag it onto a track above, where it plays.")}</li>
                <li><b>{t("Sur mobile :", "On mobile:")}</b> {t("pose le doigt sur la poignée ⠿ à gauche du disque, garde-le appuyé et glisse-le sur une piste (le reste de la liste défile normalement).", "put your finger on the ⠿ handle left of the record, hold it down and drag it onto a track (the rest of the list scrolls normally).")}</li>
                <li><b>{t("Le plus simple :", "Easiest:")}</b> {t("touche « + » : le disque est ajouté à la fin du mix, sur sa propre piste. Tu pourras ensuite le déplacer ou régler ses heures en le sélectionnant.", "tap “+”: the record is added at the end of the mix on its own track. You can then move it or set its times by selecting it.")}</li>
              </ol>
            </div>
            <div className="tl-crate-list">
              {visibleCrate.slice(0, 300).map((r) => {
                const inMix = used.has(r.url);
                return (
                  <div key={r.listingId} className={`tl-crate-row${inMix ? " is-used" : ""}`} onPointerDown={inMix ? undefined : (e) => begin(e, { kind: "crate", rec: r }, `${r.artist} — ${r.title}`)}>
                    <span className="tl-handle" aria-hidden>⠿</span>
                    <span className="tl-crate-main">
                      <strong>{r.artist}</strong>
                      <span>{r.title}</span>
                    </span>
                    <span className="tl-crate-price">{r.price != null && r.currency === "EUR" ? formatPrice(r.price, lang) : ""}</span>
                    {inMix ? (
                      <span className="tl-crate-in">{t("dans le mix", "in the mix")}</span>
                    ) : (
                      <button type="button" className="chip tl-plus" onClick={() => quickAdd(r)} onPointerDown={(e) => e.stopPropagation()} aria-label={`${t("Ajouter", "Add")} ${r.title}`}>+</button>
                    )}
                  </div>
                );
              })}
              {visibleCrate.length > 300 && <p className="muted" style={{ fontSize: 12 }}>{t("Affine ta recherche pour voir les autres disques.", "Refine your search to see the other records.")}</p>}
            </div>
          </>
        )}
      </div>

      <p className="hint">
        {t("Glisse un disque de ton bac directement sur une piste : il est ajouté au mix et son heure de passage se règle toute seule. Plusieurs pistes permettent de superposer les disques (mix en fondu). Clique sur un disque placé pour écouter le mix à cet endroit.", "Drag a record from your crate straight onto a track: it is added to the mix and its start time is set for you. Several tracks let records overlap (blended mix). Click a placed record to listen to the mix at that point.")}
        {!mix.duration_minutes && ` ${t("Renseigne la durée du mix plus haut pour une échelle exacte (1 h par défaut).", "Set the mix duration above for an exact scale (1 h by default).")}`}
      </p>

      {drag && <div className="tl-ghost" style={{ left: drag.x, top: drag.y }}>{drag.label}</div>}
    </div>
  );
}
