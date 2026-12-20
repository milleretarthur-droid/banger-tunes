"use client";

import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n";
import { BackIcon } from "./Icons";

/** Flèche « retour » en haut des pages de détail (mobile) : remplace le bouton Retour de la barre du bas. */
export default function BackButton({ fallback = "/" }: { fallback?: string }) {
  const t = useT();
  const router = useRouter();
  return (
    <button type="button" className="back-btn" aria-label={t("Retour", "Back")} onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}>
      <BackIcon />
    </button>
  );
}
