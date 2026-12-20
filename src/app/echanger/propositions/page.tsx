"use client";

import BackButton from "@/components/BackButton";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";
import type { SwapProposal } from "@/lib/swap";

type Row = SwapProposal & { who: string };

export default function PropositionsPage() {
  const t = useT();
  const { session, ready } = useSession();
  const uid = session?.user.id ?? null;
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !uid) return;
    void (async () => {
      const { data } = await sb.from("swap_proposals").select("*").order("updated_at", { ascending: false }).limit(100);
      const list = (data ?? []) as SwapProposal[];
      const ids = [...new Set(list.map((p) => (p.from_user === uid ? p.to_user : p.from_user)))];
      const { data: profs } = ids.length ? await sb.from("swap_profiles").select("user_id,display_name").in("user_id", ids) : { data: [] };
      const names = new Map(((profs ?? []) as { user_id: string; display_name: string }[]).map((p) => [p.user_id, p.display_name]));
      setRows(list.map((p) => ({ ...p, who: names.get(p.from_user === uid ? p.to_user : p.from_user) ?? "?" })));
    })();
  }, [uid]);
  if (!ready) return <div className="fav-page muted">{t("Chargement…", "Loading…")}</div>;
  if (!session) return <div className="fav-page"><Link className="btn" href="/connexion?next=/echanger/propositions">{t("Se connecter", "Log in")}</Link></div>;
  const st: Record<SwapProposal["status"], string> = { pending: t("En attente", "Pending"), accepted: t("Acceptée", "Accepted"), declined: t("Refusée", "Declined"), cancelled: t("Annulée", "Cancelled"), done: t("Terminée", "Done") };
  return (
    <div className="fav-page">
      <p className="hint"><Link href="/echanger">← {t("Swapper", "Swap")}</Link></p>
      <BackButton fallback="/echanger" />
      <h1 className="display">{t("Mes swaps", "My swaps")}</h1>
      {rows === null ? <p className="muted">{t("Chargement…", "Loading…")}</p> : rows.length === 0 ? <p className="muted">{t("Aucun swap pour l'instant.", "No swaps yet.")}</p> : (
        <div className="swap-list">
          {rows.map((p) => (
            <Link key={p.id} href={`/echanger/proposition/${p.id}`} className="swap-card">
              <div className="swap-card-top"><strong>{p.from_user === uid ? t("Vers", "To") : t("De", "From")} {p.who}</strong><span className={`swap-tag${p.status === "pending" && p.to_user === uid ? " swap-tag-on" : ""}`}>{p.status === "pending" && p.to_user === uid ? t("À répondre", "Reply needed") : st[p.status]}</span></div>
              <div className="muted">{p.handover === "hand" ? t("En main propre", "In person") : t("Envoi", "Shipping")} · {new Date(p.updated_at).toLocaleDateString()}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
