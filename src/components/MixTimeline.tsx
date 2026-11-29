"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { formatTimestamp, mixEmbedUrl, PLATFORM_LABEL } from "@/lib/mixes";
import type { Mix, MixTrack } from "@/lib/types";

export const MAX_LANES = 8;
const BLOCK_SECONDS = 240; // largeur visuelle d'un disque sur la piste
const SNAP = 5;

/** Piste d'un disque : sa piste enregistrée, ou la piste 1 s'il a seulement une heure de passage (saisie à l'ancienne). */
export const laneOf = (tk: MixTrack): number | null => (tk.start_seconds == null ? null : tk.lane ?? 1);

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

type Drag = { id: string; label: string; fromBlock: boolean; offset: number; x: number; y: number; startX: number; startY: number };

/**
 * Préview du mix + pistes 1, 2, 3… : on glisse les disques depuis « Disques à placer » sur une piste,
 * à l'endroit du mix où ils passent. Fonctionne à la souris et au doigt (événements pointeur).
 */
export default function MixTimeline({
  mix,
  tracks,
  onPlace,
  onSort,
}: {
  mix: Mix;
  tracks: MixTrack[];
  /** Place un disque (piste + heure), ou le retire de la timeline (null). */
  onPlace: (tk: MixTrack, spot: { lane: number; start: number } | null) => Promise<void>;
  onSort: () => Promise<void>;
}) {
  const t = useT();
  const [extraLanes, setExtraLanes] = useState(2);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [ytStart, setYtStart] = useState<number | null>(null);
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
  const maxStart = placed.reduce((m, x) => Math.max(m, x.start_seconds ?? 0), 0);
  const base = mix.duration_minutes ? mix.duration_minutes * 60 : 3600;
  const total = Math.max(base, maxStart + BLOCK_SECONDS);
  const step = total <= 1800 ? 300 : total <= 7200 ? 600 : 1800;
  const ticks = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step);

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

  function begin(e: React.PointerEvent, tk: MixTrack, fromBlock: boolean) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setDrag({ id: tk.id, label: tk.title, fromBlock, offset: fromBlock ? e.clientX - rect.left : 0, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
  }

  const finish = useCallback(
    (clientX: number, clientY: number) => {
      const d = dragRef.current;
      setDrag(null);
      if (!d) return;
      const tk = tracks.find((x) => x.id === d.id);
      if (!tk) return;
      const moved = Math.hypot(clientX - d.startX, clientY - d.startY) > 5;
      if (!moved) {
        if (d.fromBlock && tk.start_seconds != null) void seek(tk.start_seconds);
        return;
      }
      for (let i = 0; i < laneCount; i++) {
        const el = laneRefs.current[i];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (clientY >= r.top && clientY <= r.bottom && clientX >= r.left - 30 && clientX <= r.right + 30) {
          const raw = ((clientX - d.offset - r.left) / r.width) * total;
          const start = Math.round(Math.min(Math.max(raw, 0), total - SNAP) / SNAP) * SNAP;
          void onPlace(tk, { lane: i + 1, start });
          return;
        }
      }
      const tr = trayRef.current?.getBoundingClientRect();
      if (d.fromBlock && tr && clientY >= tr.top && clientY <= tr.bottom && clientX >= tr.left && clientX <= tr.right) void onPlace(tk, null);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tracks, laneCount, total, onPlace],
  );

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
    const up = (e: PointerEvent) => finish(e.clientX, e.clientY);
    const cancel = () => setDrag(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [drag === null, finish]); // eslint-disable-line react-hooks/exhaustive-deps

  const laneEmpty = (n: number) => !placed.some((x) => (laneOf(x) ?? 1) === n);

  return (
    <div className="tl">
      <div className={`tl-player mix-${mix.platform}`}>
        {src ? (
          <iframe key={ytStart ?? "start"} ref={frameRef} src={src} title={`${PLATFORM_LABEL[mix.platform]} — ${mix.title}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        ) : (
          <p className="muted" style={{ padding: 16 }}>{t("Le lien du mix n'est plus valide : corrige-le plus haut pour voir la préview.", "The mix link is no longer valid: fix it above to see the preview.")}</p>
        )}
      </div>

      <div ref={trayRef} className="tl-tray">
        <div className="tl-tray-head">{t("Disques à placer", "Records to place")} ({tray.length})</div>
        {tray.length === 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {tracks.length === 0 ? t("Ajoute des disques ci-dessous ou importe ton bac Discogs, ils apparaîtront ici.", "Add records below or import your Discogs crate: they will show up here.") : t("Tous les disques sont placés. Glisse un disque ici pour le retirer de la piste.", "All records are placed. Drag a record here to take it off the track.")}
          </p>
        ) : (
          <div className="tl-tray-list">
            {tray.map((tk) => (
              <div key={tk.id} className="tl-chip" onPointerDown={(e) => begin(e, tk, false)} title={`${tk.artist} — ${tk.title}`}>
                <strong>{tk.title}</strong>
                <span>{tk.artist}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="tl-scroll">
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
            <span className="tl-lane-name">{t("Piste", "Track")} {n}</span>
            <div ref={(el) => { laneRefs.current[n - 1] = el; }} className="tl-lane">
              {ticks.map((s) => <i key={s} className="tl-grid" style={{ left: `${(s / total) * 100}%` }} />)}
              {placed
                .filter((x) => (laneOf(x) ?? 1) === n)
                .map((tk) => {
                  const start = tk.start_seconds ?? 0;
                  const w = Math.min(BLOCK_SECONDS, Math.max(total - start, 30));
                  return (
                    <div
                      key={tk.id}
                      className={`tl-block${drag?.id === tk.id ? " is-dragging" : ""}${tk.sold ? " is-sold" : ""}`}
                      style={{ left: `${(start / total) * 100}%`, width: `${(w / total) * 100}%` }}
                      onPointerDown={(e) => begin(e, tk, true)}
                      title={`${formatTimestamp(start)} · ${tk.artist} — ${tk.title}`}
                    >
                      <b>{tk.title}</b>
                      <small>{formatTimestamp(start)} · {tk.artist}</small>
                    </div>
                  );
                })}
            </div>
          </div>
        ))}
      </div>

      <div className="control-meta">
        <button type="button" className="chip" onClick={() => setExtraLanes(Math.min(MAX_LANES, laneCount + 1))} disabled={laneCount >= MAX_LANES}>
          + {t("Ajouter une piste", "Add a track")}
        </button>
        <button type="button" className="chip" onClick={() => setExtraLanes(Math.max(1, laneCount - 1))} disabled={laneCount <= 1 || !laneEmpty(laneCount)} title={t("Retire la dernière piste si elle est vide", "Removes the last track if it is empty")}>
          − {t("Retirer la dernière piste", "Remove the last track")}
        </button>
        <button type="button" className="chip" onClick={() => void onSort()} disabled={placed.length === 0}>
          {t("Ordonner la liste selon la timeline", "Order the list by the timeline")}
        </button>
      </div>
      <p className="hint">
        {t("Glisse un disque sur une piste : l'heure de passage se règle toute seule. Plusieurs pistes permettent de superposer les disques (mix en fondu). Clique sur un disque placé pour écouter le mix à cet endroit.", "Drag a record onto a track: its start time is set for you. Several tracks let records overlap (blended mix). Click a placed record to listen to the mix at that point.")}
        {!mix.duration_minutes && ` ${t("Renseigne la durée du mix plus haut pour une échelle exacte (1 h par défaut).", "Set the mix duration above for an exact scale (1 h by default).")}`}
      </p>

      {drag && (
        <div className="tl-ghost" style={{ left: drag.x, top: drag.y }}>{drag.label}</div>
      )}
    </div>
  );
}
