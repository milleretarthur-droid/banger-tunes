"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";

/** Mon compte : l'adresse e-mail, le type de compte (auditeur, DJ ou magasin), les raccourcis et la déconnexion. */
export default function ComptePage() {
  const t = useT();
  const { session, ready } = useSession();
  const [profile, setProfile] = useState<{ name: string; slug: string; kind: "dj" | "store" } | null | undefined>(undefined);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !userId) return;
    sb.from("djs").select("name,slug,kind").eq("user_id", userId).maybeSingle().then(({ data }) => setProfile((data as { name: string; slug: string; kind: "dj" | "store" } | null) ?? null));
  }, [userId]);

  if (!ready) return <div className="fav-page muted">{t("Chargement…", "Loading…")}</div>;
  if (!session) {
    return (
      <div className="fav-page">
        <h1 className="display">{t("Mon compte", "My account")}</h1>
        <p className="muted" style={{ margin: "10px 0 20px" }}>{t("Connecte-toi pour retrouver tes favoris, ta wantlist ou ton espace DJ / magasin.", "Log in to find your favourites, your wantlist or your DJ / shop space.")}</p>
        <div className="control-meta">
          <Link href="/connexion?next=/compte" className="btn">{t("Se connecter", "Log in")}</Link>
          <Link href="/connexion?mode=inscription&next=/compte" className="btn-ghost">{t("Créer un compte", "Create an account")}</Link>
        </div>
      </div>
    );
  }
  const type = profile === undefined ? "…" : profile ? (profile.kind === "store" ? t("Magasin de vinyles", "Record shop") : "DJ") : t("Utilisateur (auditeur)", "User (listener)");
  return (
    <div className="fav-page">
      <h1 className="display">{t("Mon compte", "My account")}</h1>
      <div className="fav-row"><div><div className="fav-sub">{t("Adresse e-mail", "E-mail address")}</div><div className="fav-title">{session.user.email}</div></div></div>
      <div className="fav-row"><div><div className="fav-sub">{t("Type de compte", "Account type")}</div><div className="fav-title">{type}{profile ? ` · ${profile.name}` : ""}</div></div></div>
      <div className="control-meta" style={{ marginTop: 22 }}>
        <Link href="/favoris" className="btn">{t("Mes favoris", "My favourites")}</Link>
        {profile && <Link href="/regie" className="btn-ghost">{profile.kind === "store" ? t("Mon espace magasin", "My shop space") : t("Mon espace DJ", "My DJ space")}</Link>}
        {profile && <Link href={`/dj/${profile.slug}`} className="btn-ghost">{t("Ma page publique", "My public page")}</Link>}
      </div>
      <div className="control-meta" style={{ marginTop: 28 }}>
        <button className="btn-ghost" onClick={() => void getSupabase()?.auth.signOut()}>{t("Se déconnecter", "Log out")}</button>
      </div>
    </div>
  );
}
