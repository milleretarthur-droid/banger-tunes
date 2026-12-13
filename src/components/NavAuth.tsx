"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";
import NavMenu from "@/components/NavMenu";
import { PersonIcon, ShieldIcon } from "@/components/NavIcons";

export default function NavAuth() {
  const t = useT();
  const { session, ready } = useSession();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isCreator, setIsCreator] = useState<boolean | null>(null);
  const [kind, setKind] = useState<"dj" | "store" | null>(null);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !userId) {
      setIsAdmin(false);
      setIsCreator(null);
      setKind(null);
      return;
    }
    let cancelled = false;
    sb.from("djs").select("id,kind").eq("user_id", userId).maybeSingle().then(({ data }) => {
      if (cancelled) return;
      setKind((data as { kind?: "dj" | "store" } | null)?.kind ?? null);
      setIsCreator(Boolean(data) || Boolean(session?.user.user_metadata?.signup_profile));
    });
    sb.from("admins")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setIsAdmin(Boolean(data));
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!ready) {
    return (
      <span className="nav-icon" aria-hidden style={{ visibility: "hidden" }}>
        <PersonIcon />
        {t("Connexion", "Log in")}
      </span>
    );
  }
  return session ? (
    <>
      {isAdmin && <Link href="/admin" className="nav-icon nav-icon-admin"><ShieldIcon />Admin</Link>}
      <NavMenu
        icon={<PersonIcon />}
        label={isCreator ? t("Mon espace", "My space") : t("Mon compte", "My account")}
        items={[
          { href: "/compte", label: t("Mon compte", "My account"), hint: t("Utilisateur, e-mail, déconnexion", "User, e-mail, log out") },
          ...(isCreator !== false ? [{ href: "/regie", label: kind === "store" ? t("Mon espace magasin", "My shop space") : kind === "dj" ? t("Mon espace DJ", "My DJ space") : t("Mon espace DJ / magasin", "My DJ / shop space"), hint: t("Profil, mixes, lives, impact", "Profile, mixes, lives, impact") }] : []),
          { href: "/favoris", label: t("Mes favoris", "My favourites"), hint: t("Lives, mixes, wantlist", "Lives, mixes, wantlist") },
        ]}
      />
    </>
  ) : (
    <Link href="/connexion" className="nav-icon">
      <PersonIcon />
      {t("Connexion", "Log in")}
    </Link>
  );
}
