"use client";

import { useState } from "react";
import { ConsentGate } from "@/lib/consent";
import { useT } from "@/lib/i18n";

type Vid = { id: string; title: string };

/** Écoute d'un disque d'une bibliothèque : vidéos YouTube liées au disque sur Discogs (chargées à la demande, jamais conservées), ou lien fourni par le membre. */
export default function SwapVideo({ releaseId, videoId }: { releaseId: number | null; videoId: string | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [vids, setVids] = useState<Vid[] | null>(null);
  const [cur, setCur] = useState(0);
  const [failed, setFailed] = useState(false);
  if (!releaseId && !videoId) return null;

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next || vids) return;
    let list: Vid[] = [];
    if (releaseId) {
      try {
        const res = await fetch(`/api/discogs/release/${releaseId}`);
        if (res.ok) list = ((await res.json()) as { videos?: Vid[] }).videos ?? [];
      } catch {
        /* Discogs indisponible : on retombe sur le lien du membre */
      }
    }
    if (videoId && !list.some((v) => v.id === videoId)) list = [{ id: videoId, title: t("Extrait du membre", "Member's clip") }, ...list];
    setVids(list);
    if (list.length === 0) setFailed(true);
  }

  return (
    <div className="swap-video">
      <button type="button" className="chip" onClick={() => void toggle()} aria-expanded={open}>▶ {open ? t("Fermer", "Close") : t("Écouter", "Listen")}</button>
      {open && (
        <div className="swap-video-box">
          {failed ? (
            <p className="muted">{t("Pas d'extrait disponible pour ce disque.", "No preview available for this record.")}</p>
          ) : vids === null ? (
            <p className="muted">{t("Chargement…", "Loading…")}</p>
          ) : (
            <ConsentGate service="YouTube">
              <div className="swap-frame">
                <iframe
                  key={vids[cur]?.id}
                  src={`https://www.youtube-nocookie.com/embed/${vids[cur]?.id}?playsinline=1&rel=0&modestbranding=1`}
                  title={vids[cur]?.title || "YouTube"}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
              {vids.length > 1 && (
                <div className="swap-tracks">
                  {vids.map((v, i) => <button key={v.id} type="button" className={`chip${i === cur ? " is-selected" : ""}`} onClick={() => setCur(i)}>{v.title || `${t("Piste", "Track")} ${i + 1}`}</button>)}
                </div>
              )}
            </ConsentGate>
          )}
        </div>
      )}
    </div>
  );
}
