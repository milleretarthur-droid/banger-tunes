"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { parseSellerUsername } from "@/lib/discogs-url";
import Link from "next/link";
import { useT } from "@/lib/i18n";
import type { PublishedCrate } from "@/lib/crates";
import { SearchIcon } from "@/components/Icons";
import { useDiscogs } from "@/components/DiscogsConnect";

export default function BacForm({ crates = [] }: { crates?: PublishedCrate[] }) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { token, status } = useDiscogs();

  function go(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const u = parseSellerUsername(String(new FormData(e.currentTarget).get("seller") ?? ""));
    if (!u) return setError(t("Entre un nom de vendeur Discogs ou le lien de son profil.", "Enter a Discogs seller name or the link to their profile."));
    router.push(`/digger/${encodeURIComponent(u)}`);
  }

  return (
    <div className="record-page digger-home">
      <div className="digger-home-main">
        <h1 className="display" style={{ fontSize: "clamp(34px, 6vw, 64px)" }}>{t("Digger", "Digger")}</h1>
        <p className="muted digger-home-lead">
          {t(
            "Écoute le bac d'un vendeur Discogs, disque après disque. Tu achètes quand ça te parle.",
            "Listen to a Discogs seller's crate, record after record. Buy when something hits.",
          )}
        </p>
        {status?.connected ? (
          <div className="digger-mine">
            <p className="mono-label">{t("Ton bac Discogs", "Your Discogs crate")}</p>
            <strong>{status.username}</strong>
            <p className="muted">{status.forSale != null ? `${status.forSale.toLocaleString()} ${t("disques en vente", "records for sale")}` : t("Tes disques en vente", "Your records for sale")}</p>
            <Link href={`/digger/${encodeURIComponent(status.username ?? "")}`} className="btn">▶ {t("Écouter mon bac", "Listen to my crate")}</Link>
          </div>
        ) : token && status && (
          <div className="digger-mine">
            <p className="mono-label">{t("Ton bac", "Your crate")}</p>
            <strong>{t("Écoute tes propres disques", "Listen to your own records")}</strong>
            <p className="muted">{t("Connecte Discogs : on charge ta bibliothèque.", "Connect Discogs: we load your library.")}</p>
            <Link href="/compte" className="btn">{t("Connecter Discogs", "Connect Discogs")}</Link>
          </div>
        )}
        <p className="mono-label digger-home-label">{t("Un autre vendeur", "Another seller")}</p>
        <form className="digger-search" onSubmit={go}>
          <label htmlFor="seller" className="sr-only">{t("Vendeur Discogs", "Discogs seller")}</label>
          <span className="digger-search-field">
            <SearchIcon />
            <input id="seller" name="seller" required placeholder={t("Nom ou lien Discogs", "Discogs name or link")} aria-describedby={error ? "seller-err" : undefined} />
          </span>
          <button className="btn" type="submit">{t("Ouvrir", "Open")}</button>
        </form>
        {error && <p id="seller-err" className="error" role="alert">{error}</p>}
      </div>
      {crates.length > 0 && (
        <section className="digger-home-crates" aria-label={t("Bacs publiés", "Published crates")}>
          <p className="mono-label digger-home-label">{t("Bacs publiés", "Published crates")}</p>
          <ul className="crate-rows">
            {crates.map((c) => (
              <li key={c.seller}>
                <Link href={`/digger/${encodeURIComponent(c.seller)}`} className="crate-row">
                  <span>
                    <strong>{c.name}</strong>
                    <small>{c.kind === "store" ? t("Magasin", "Shop") : "DJ"}</small>
                  </span>
                  <span className="crate-play" aria-label={t("Écouter le bac", "Listen to the crate")}>▶</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
