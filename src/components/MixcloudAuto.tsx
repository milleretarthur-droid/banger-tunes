"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { MIX_STYLES } from "@/lib/mixes";

type Ids = { url: string; title: string; style: string; duration: string };

const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Remplissage automatique depuis le lien Mixcloud, SoundCloud ou YouTube (y compris les liens courts on.soundcloud.com de l'appli) : dès que le lien est collé, le titre, le style, la durée et la cover sont repris
 * (lecture publique). Un champ n'est rempli que s'il est vide, ou s'il contient encore ce que Mixcloud y avait mis : ce que le DJ
 * a modifié à la main n'est jamais écrasé.
 */
export default function MixcloudAuto({ ids, cover, onFilled }: { ids: Ids; cover: { value: string | null; set: (url: string | null) => void }; onFilled?: (text: string) => void }) {
  const t = useT();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef<{ url: string; title?: string; style?: string; duration?: string; cover?: string }>({ url: "" });
  const coverRef = useRef(cover);
  coverRef.current = cover;
  const onFilledRef = useRef(onFilled);
  onFilledRef.current = onFilled;

  useEffect(() => {
    const input = document.getElementById(ids.url) as HTMLInputElement | null;
    if (!input) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let seq = 0;

    const fill = (id: string, key: "title" | "style" | "duration", value: string) => {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (!el || !value) return false;
      if (el.value.trim() && el.value !== last.current[key]) return false; // modifié à la main : on n'y touche pas
      el.value = value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      last.current[key] = value;
      return true;
    };

    async function run() {
      const url = input!.value.trim();
      if (/^https:\/\/(on\.|www\.|m\.)?soundcloud\.com\//i.test(url) && url !== last.current.url) return void runSimple(url, "soundcloud");
      if (/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url) && url !== last.current.url) return void runSimple(url, "youtube");
      if (!/^https:\/\/(www\.|m\.)?mixcloud\.com\/[^/]+\/[^/]+/i.test(url) || url === last.current.url) return;
      const mine = ++seq;
      setBusy(true);
      setMsg(null);
      try {
        const res = await fetch(`/api/mixcloud/info?url=${encodeURIComponent(url)}`);
        if (mine !== seq) return;
        if (!res.ok) {
          setMsg({ ok: false, text: res.status === 404 ? t("Mix introuvable sur Mixcloud : vérifie le lien.", "Mix not found on Mixcloud: check the link.") : t("Mixcloud ne répond pas pour le moment : remplis les champs à la main.", "Mixcloud is not answering right now: fill in the fields by hand.") });
          return;
        }
        const info = (await res.json()) as { name: string; duration_minutes: number | null; tags: string[]; picture: string | null };
        last.current.url = url;
        const known = info.tags.find((tag) => MIX_STYLES.some((s) => norm(s) === norm(tag)));
        const style = known ? (MIX_STYLES.find((s) => norm(s) === norm(known)) ?? known) : (info.tags[0] ?? "");
        const done: string[] = [];
        if (fill(ids.title, "title", info.name)) done.push(t("titre", "title"));
        if (fill(ids.style, "style", style)) done.push("style");
        if (fill(ids.duration, "duration", info.duration_minutes ? String(info.duration_minutes) : "")) done.push(t("durée", "duration"));
        const c = coverRef.current;
        if (info.picture && (!c.value || c.value === last.current.cover)) {
          c.set(info.picture);
          last.current.cover = info.picture;
          done.push("cover");
        }
        setMsg({ ok: true, text: done.length ? `${t("Repris depuis Mixcloud", "Filled from Mixcloud")} : ${done.join(", ")}. ${t("Tu peux tout modifier.", "You can edit everything.")}` : t("Lien Mixcloud reconnu.", "Mixcloud link recognised.") });
        if (done.length) onFilledRef.current?.(`${t("Repris depuis Mixcloud", "Filled from Mixcloud")} : ${done.join(", ")}.`);
      } catch {
        if (mine === seq) setMsg({ ok: false, text: t("Mixcloud ne répond pas pour le moment : remplis les champs à la main.", "Mixcloud is not answering right now: fill in the fields by hand.") });
      } finally {
        if (mine === seq) setBusy(false);
      }
    }

    async function runSimple(url: string, platform: "soundcloud" | "youtube") {
      const label = platform === "soundcloud" ? "SoundCloud" : "YouTube";
      const mine = ++seq;
      setBusy(true);
      setMsg(null);
      try {
        const res = await fetch(`/api/${platform}/info?url=${encodeURIComponent(url)}`);
        if (mine !== seq) return;
        if (!res.ok) {
          setMsg({ ok: false, text: res.status === 404 ? (platform === "soundcloud" ? t("Lien SoundCloud non reconnu : ouvre le mix dans ton navigateur et copie l'adresse complète (soundcloud.com/artiste/titre).", "SoundCloud link not recognised: open the mix in your browser and copy the full address (soundcloud.com/artist/title).") : t("Vidéo YouTube introuvable ou non intégrable : vérifie le lien.", "YouTube video not found or not embeddable: check the link.")) : t(`${label} ne répond pas pour le moment : remplis les champs à la main.`, `${label} is not answering right now: fill in the fields by hand.`) });
          return;
        }
        const info = (await res.json()) as { url: string; name: string; picture: string | null };
        // Le lien (court, ou avec des paramètres de suivi) est remplacé par l'adresse propre du mix (c'est elle qui est enregistrée).
        if (info.url && input!.value.trim() === url) input!.value = info.url;
        last.current.url = info.url || url;
        const done: string[] = [];
        if (fill(ids.title, "title", info.name)) done.push(t("titre", "title"));
        const c = coverRef.current;
        if (info.picture && (!c.value || c.value === last.current.cover)) {
          c.set(info.picture);
          last.current.cover = info.picture;
          done.push("cover");
        }
        if (done.length) onFilledRef.current?.(`${t("Repris depuis", "Filled from")} ${label} : ${done.join(", ")}.`);
        setMsg({ ok: true, text: done.length ? `${t("Repris depuis", "Filled from")} ${label} : ${done.join(", ")}. ${t(`Style et durée sont à saisir : ${label} ne les donne pas.`, `Style and duration are yours to fill in: ${label} does not provide them.`)}` : t(`Lien ${label} reconnu.`, `${label} link recognised.`) });
      } catch {
        if (mine === seq) setMsg({ ok: false, text: t(`${label} ne répond pas pour le moment : remplis les champs à la main.`, `${label} is not answering right now: fill in the fields by hand.`) });
      } finally {
        if (mine === seq) setBusy(false);
      }
    }

    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void run(), 500);
    };
    input.addEventListener("input", schedule);
    input.addEventListener("change", schedule);
    input.addEventListener("blur", schedule);
    schedule(); // lien déjà présent à l'ouverture (éditeur) : seuls les champs vides sont complétés
    return () => {
      clearTimeout(timer);
      input.removeEventListener("input", schedule);
      input.removeEventListener("change", schedule);
      input.removeEventListener("blur", schedule);
    };
  }, [ids.url, ids.title, ids.style, ids.duration, t]);

  if (!busy && !msg) return null;
  return <p className={msg && !msg.ok ? "error" : "muted"} style={{ gridColumn: "1 / -1", margin: 0 }}>{busy ? t("Lecture du lien du mix…", "Reading the mix link…") : msg?.text}</p>;
}
