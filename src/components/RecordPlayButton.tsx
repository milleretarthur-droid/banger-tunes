"use client";

import { useGlobalPlayer, type PlayerSource } from "@/components/GlobalPlayer";
import { PlayIcon } from "@/components/NavIcons";

/** « Écouter » : lance le passage du disque dans le mix ou le live d'origine, dans le mini-lecteur. */
export default function RecordPlayButton({ source, start, label, className = "rec-play" }: { source: PlayerSource; start: number; label: string; className?: string }) {
  const player = useGlobalPlayer();
  return (
    <button type="button" className={className} onClick={() => player?.play(source, start)} title={`${label} · ${source.subtitle ?? ""}`}>
      <PlayIcon />
      {label}
    </button>
  );
}
