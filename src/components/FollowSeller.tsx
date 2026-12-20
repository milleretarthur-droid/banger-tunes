"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";
import { HeartIcon } from "@/components/Icons";

/** Bouton « Suivre » d'un vendeur Discogs. Visiter le bac d'un vendeur suivi remet à zéro ses nouveautés. */
export default function FollowSeller({ seller }: { seller: string }) {
  const t = useT();
  const path = usePathname();
  const { session, ready } = useSession();
  const userId = session?.user.id ?? null;
  const [on, setOn] = useState<boolean | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const name = seller.toLowerCase();

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !userId) return setOn(false);
    let cancelled = false;
    sb.from("seller_follows").select("seller").eq("seller", name).maybeSingle().then(({ data }) => {
      if (cancelled) return;
      setOn(Boolean(data));
      // On a vu le bac : les nouveautés d'avant cette visite ne comptent plus. Le décalage laisse la page « Mes vendeurs » les afficher.
      if (data) window.setTimeout(() => void sb.from("seller_follows").update({ last_seen_at: new Date().toISOString() }).eq("seller", name), 20000);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, name]);

  if (ready && !session) {
    return <Link className="chip" href={`/connexion?mode=inscription&next=${encodeURIComponent(path || "/")}`}><HeartIcon /> {t("Suivre", "Follow")}</Link>;
  }
  async function toggle() {
    const sb = getSupabase();
    if (!sb || on === null) return;
    setErr(null);
    const next = !on;
    setOn(next);
    const { error } = next ? await sb.from("seller_follows").insert({ seller: name }) : await sb.from("seller_follows").delete().eq("seller", name);
    if (error) {
      setOn(!next);
      setErr(error.message.includes("Limite") ? t("Limite de 30 vendeurs suivis atteinte.", "Limit of 30 followed sellers reached.") : t("Action impossible pour le moment.", "Could not do that right now."));
    }
  }
  return (
    <>
      <button type="button" className={`chip${on ? " is-selected" : ""}`} aria-pressed={Boolean(on)} onClick={toggle}>
        <HeartIcon on={Boolean(on)} /> {on ? t("Suivi", "Following") : t("Suivre", "Follow")}
      </button>
      {err && <span className="error" role="alert">{err}</span>}
    </>
  );
}
