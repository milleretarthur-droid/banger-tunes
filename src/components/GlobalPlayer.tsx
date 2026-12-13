"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ConsentGate } from "@/lib/consent";
import { mixEmbedUrl, PLATFORM_LABEL } from "@/lib/mixes";
import { youtubeEmbedUrl } from "@/lib/youtube";
import { useT } from "@/lib/i18n";

/** Ce que le lecteur global sait jouer : un live (replay ou direct) YouTube, ou un mix YouTube / Mixcloud / SoundCloud. */
export type PlayerSource = {
  key: string;
  kind: "live" | "mix";
  platform: "youtube" | "mixcloud" | "soundcloud";
  url: string;
  title: string;
  subtitle: string | null;
  href: string;
};

type Ctx = {
  active: PlayerSource | null;
  /** Lance (ou replace) la lecture, depuis un clic de l'auditeur. */
  play: (source: PlayerSource, start?: number | null) => void;
  /** Utilisé par PlayerSlot : l'emplacement de la page où le lecteur doit s'afficher. */
  registerSlot: (el: HTMLElement | null, source: PlayerSource) => void;
  /** Un autre contenu joue déjà : la page propose de le remplacer. */
  conflictWith: (source: PlayerSource) => PlayerSource | null;
  close: () => void;
};

const PlayerContext = createContext<Ctx | null>(null);
export const useGlobalPlayer = () => useContext(PlayerContext);

/* eslint-disable @typescript-eslint/no-explicit-any */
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

function srcFor(source: PlayerSource, start: number | null, autoplay: boolean): string | null {
  const opts = { start: start ?? undefined, autoplay };
  return source.kind === "live" ? youtubeEmbedUrl(source.url, opts) : mixEmbedUrl(source.platform, source.url, source.platform === "youtube" ? opts : {});
}

type Box = { top: number; left: number; width: number; height: number; fixed?: boolean };

export function GlobalPlayerProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [active, setActive] = useState<PlayerSource | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const [nonce, setNonce] = useState(0);
  const [interacted, setInteracted] = useState(false);
  const [slot, setSlot] = useState<{ el: HTMLElement; source: PlayerSource } | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [mounted, setMounted] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const widgetRef = useRef<any>(null);
  const interactedRef = useRef(false);
  const activeRef = useRef<PlayerSource | null>(null);
  interactedRef.current = interacted;
  activeRef.current = active;

  useEffect(() => setMounted(true), []);

  const registerSlot = useCallback((el: HTMLElement | null, source: PlayerSource) => {
    if (!el) {
      setSlot(null);
      // Rien n'a été lancé : on libère le lecteur, il ne reste que s'il joue.
      if (!interactedRef.current) setActive(null);
      return;
    }
    setSlot({ el, source });
    const cur = activeRef.current;
    if (!cur || (cur.key !== source.key && !interactedRef.current)) {
      setActive(source);
      setStart(null);
      setNonce(0);
      setInteracted(false);
    }
  }, []);

  const play = useCallback((source: PlayerSource, from?: number | null) => {
    window.dispatchEvent(new Event("bt:stop-bg")); // le Digger / la Radio en arrière-plan se taisent
    if (activeRef.current?.key !== source.key) widgetRef.current = null;
    setActive(source);
    setStart(from ?? null);
    setNonce((n) => n + 1);
    setInteracted(true);
  }, []);

  const close = useCallback(() => {
    widgetRef.current = null;
    setActive(null);
    setStart(null);
    setNonce(0);
    setInteracted(false);
  }, []);

  useEffect(() => {
    const stop = () => close();
    window.addEventListener("bt:stop-global", stop);
    return () => window.removeEventListener("bt:stop-global", stop);
  }, [close]);

  const conflictWith = useCallback((source: PlayerSource) => (active && interacted && active.key !== source.key ? active : null), [active, interacted]);

  // Un clic dans le lecteur déplace le focus vers l'iframe : c'est le signal que l'auditeur a lancé la lecture.
  useEffect(() => {
    const onBlur = () => {
      window.setTimeout(() => {
        if (frameRef.current && document.activeElement === frameRef.current) setInteracted(true);
      }, 0);
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, []);

  const inline = Boolean(active && slot && slot.source.key === active.key);

  // Le lecteur se superpose à l'emplacement de la page (coordonnées du document, il défile avec la page).
  useLayoutEffect(() => {
    if (!inline || !slot) {
      setBox(null);
      return;
    }
    const measure = () => {
      const r = slot.el.getBoundingClientRect();
      // Dans un overlay (live, mix, disque) : la page défile dans l'overlay, le lecteur se cale sur l'écran, au-dessus de l'overlay.
      const fixed = Boolean(slot.el.closest(".overlay-backdrop"));
      const next: Box = fixed
        ? { top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height), fixed: true }
        : { top: Math.round(r.top + window.scrollY), left: Math.round(r.left + window.scrollX), width: Math.round(r.width), height: Math.round(r.height) };
      setBox((b) => (b && b.top === next.top && b.left === next.left && b.width === next.width && b.height === next.height && b.fixed === next.fixed ? b : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(slot.el);
    ro.observe(document.body);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    const timer = window.setInterval(measure, 400);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      window.clearInterval(timer);
    };
  }, [inline, slot]);

  // Mixcloud et SoundCloud : on se place dans le morceau via leur API, sans recharger le lecteur.
  useEffect(() => {
    if (!active || nonce === 0 || active.platform === "youtube") return;
    const frame = frameRef.current;
    if (!frame) return;
    let cancelled = false;
    (async () => {
      try {
        if (active.platform === "mixcloud") {
          await loadScript("https://widget.mixcloud.com/media/js/widgetApi.js");
          widgetRef.current ??= (window as any).Mixcloud.PlayerWidget(frame);
          await widgetRef.current.ready;
          if (cancelled) return;
          if (start != null) await widgetRef.current.seek(start);
          await widgetRef.current.play();
        } else {
          await loadScript("https://w.soundcloud.com/player/api.js");
          const SC = (window as any).SC;
          if (!widgetRef.current) {
            const w = SC.Widget(frame);
            widgetRef.current = w;
            await new Promise<void>((resolve) => {
              let done = false;
              const finish = () => { if (!done) { done = true; resolve(); } };
              w.bind(SC.Widget.Events.READY, finish);
              setTimeout(finish, 1500);
            });
          }
          if (cancelled) return;
          if (start != null) widgetRef.current.seekTo(start * 1000);
          widgetRef.current.play();
        }
      } catch {
        /* lecteur indisponible : l'auditeur garde les commandes du lecteur */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [active, nonce, start]);

  const docked = Boolean(active) && !inline;
  useEffect(() => {
    document.body.classList.toggle("has-dock", docked);
    return () => document.body.classList.remove("has-dock");
  }, [docked]);

  const value = useMemo<Ctx>(() => ({ active, play, registerSlot, conflictWith, close }), [active, play, registerSlot, conflictWith, close]);

  const src = active ? srcFor(active, start, nonce > 0) : null;
  const frameKey = active ? `${active.key}:${active.platform === "youtube" ? nonce : 0}` : "";
  const style = inline && box ? { top: box.top, left: box.left, width: box.width, height: box.height, ...(box.fixed ? { position: "fixed" as const, zIndex: 110 } : {}) } : undefined;

  const player =
    active && (!inline || box) ? (
      <div className={`gp ${inline ? "gp-inline" : `gp-dock gp-${active.platform}`}`} style={style}>
        {!inline && (
          <div className="gp-bar">
            <Link href={active.href} className="gp-title" title={t("Revenir à la page", "Back to the page")}>
              <strong>{active.title}</strong>
              {active.subtitle && <span> · {active.subtitle}</span>}
            </Link>
            <button type="button" className="gp-close" onClick={close} aria-label={t("Fermer le lecteur", "Close the player")} title={t("Fermer le lecteur", "Close the player")}>
              ✕
            </button>
          </div>
        )}
        <div className="gp-frame">
          {src ? (
            <ConsentGate service={PLATFORM_LABEL[active.platform]}>
              <iframe
                key={frameKey}
                ref={frameRef}
                src={src}
                title={`${PLATFORM_LABEL[active.platform]} — ${active.title}`}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </ConsentGate>
          ) : (
            <div className="player-empty">{t("Ce lien n'est plus valide.", "This link is no longer valid.")}</div>
          )}
        </div>
      </div>
    ) : null;

  return (
    <PlayerContext.Provider value={value}>
      {children}
      {mounted && player ? createPortal(player, document.body) : null}
    </PlayerContext.Provider>
  );
}

/**
 * Emplacement du lecteur dans une page. La page ne contient pas d'iframe : le lecteur global vient s'y poser,
 * et reste en vie (en mini-lecteur) quand l'auditeur change de page.
 */
export function PlayerSlot({ source, className = "" }: { source: PlayerSource; className?: string }) {
  const t = useT();
  const ctx = useGlobalPlayer();
  const elRef = useRef<HTMLDivElement>(null);
  const { key, kind, platform, url, title, subtitle, href } = source;
  const register = ctx?.registerSlot;
  useEffect(() => {
    const src: PlayerSource = { key, kind, platform, url, title, subtitle, href };
    register?.(elRef.current, src);
    return () => register?.(null, src);
  }, [register, key, kind, platform, url, title, subtitle, href]);

  const other = ctx?.conflictWith(source) ?? null;
  return (
    <div ref={elRef} className={`gp-ph ${className}`.trim()}>
      {other && (
        <div className="gp-conflict">
          <p>{t("Un autre lecteur est en cours :", "Another player is running:")} <strong>{other.title}</strong></p>
          <button type="button" className="btn" onClick={() => ctx?.play(source, null)}>{t("Écouter celui-ci à la place", "Play this one instead")}</button>
        </div>
      )}
    </div>
  );
}
