"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";
import { HeartIcon, PersonIcon, ShieldIcon } from "@/components/NavIcons";

export default function NavAuth() {
  const t = useT();
  const { session, ready } = useSession();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isCreator, setIsCreator] = useState<boolean | null>(null);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !userId) {
      setIsAdmin(false);
      setIsCreator(null);
      return;
    }
    let cancelled = false;
    sb.from("djs").select("id").eq("user_id", userId).maybeSingle().then(({ data }) => {
      if (!cancelled) setIsCreator(Boolean(data) || Boolean(session?.user.user_metadata?.signup_profile));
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
      <Link href="/favoris" className="nav-icon">
        <HeartIcon />
        {t("Favoris", "Favourites")}
      </Link>
      {isCreator !== false && (
        <Link href="/regie" className="nav-icon">
          <PersonIcon />
          {t("Mon espace", "My space")}
        </Link>
      )}
    </>
  ) : (
    <Link href="/connexion" className="nav-icon">
      <PersonIcon />
      {t("Connexion", "Log in")}
    </Link>
  );
}
