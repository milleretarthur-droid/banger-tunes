"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n";
import { MIX_STYLES } from "@/lib/mixes";

type Ids = { url: string; title: string; style: string; duration: string };

const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Écrit une valeur dans un champ non contrôlé (le formulaire lit ensuite FormData). */
function setField(id: string, value: string, onlyIfEmpty: boolean) {
  const el = document.getElementById(id) as HTMLInputElement | null;
  if (!el || (onlyIfEmpty && el.value.trim())) return;
  el.value = value;
}

/** Bouton « Préremplir depuis Mixcloud » : lit le titre, la durée et le style du lien déjà collé (lecture publique, sans audio ni image). */
export default function MixcloudPrefill({ ids }: { ids: Ids }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run() {
    setMsg(null);
    const url = (document.getElementById(ids.url) as HTMLInputElement | null)?.value.trim() ?? "";
    if (!/^https:\/\/(www\.|m\.)?mixcloud\.com\//i.test(url)) {
      setMsg({ ok: false, text: t("Colle d'abord le lien d'un mix Mixcloud (https://www.mixcloud.com/…).", "First paste a Mixcloud mix link (https://www.mixcloud.com/…).") });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/mixcloud/info?url=${encodeURIComponent(url)}`);
      if (!res.ok) {
        setMsg({ ok: false, text: res.status === 404 ? t("Mix introuvable sur Mixcloud : vérifie le lien.", "Mix not found on Mixcloud: check the link.") : t("Mixcloud ne répond pas pour le moment, réessaie dans un instant.", "Mixcloud is not answering right now, try again shortly.") });
        return;
      }
      const info = (await res.json()) as { name: string; duration_minutes: number | null; tags: string[] };
      setField(ids.title, info.name, true);
      if (info.duration_minutes) setField(ids.duration, String(info.duration_minutes), false);
      const known = info.tags.find((tag) => MIX_STYLES.some((s) => norm(s) === norm(tag)));
      const style = known ? (MIX_STYLES.find((s) => norm(s) === norm(known)) ?? known) : info.tags[0];
      if (style) setField(ids.style, style, true);
      const got = [info.duration_minutes ? `${info.duration_minutes} min` : null, style || null].filter(Boolean).join(" · ");
      setMsg({ ok: true, text: `${t("Repris depuis Mixcloud", "Filled from Mixcloud")} : ${got || t("titre", "title")}. ${t("Vérifie puis enregistre.", "Check, then save.")}` });
    } catch {
      setMsg({ ok: false, text: t("Mixcloud ne répond pas pour le moment, réessaie dans un instant.", "Mixcloud is not answering right now, try again shortly.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="field">
      <button type="button" className="btn-ghost" onClick={run} disabled={busy}>
        {busy ? t("Lecture…", "Reading…") : t("Préremplir depuis Mixcloud", "Fill from Mixcloud")}
      </button>
      {msg && <p className={msg.ok ? "muted" : "error"} style={{ marginTop: 8 }}>{msg.text}</p>}
    </div>
  );
}
