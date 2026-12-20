"use client";

import { useState } from "react";
import Link from "next/link";
import Digger from "@/app/digger/[username]/Digger";
import { useT } from "@/lib/i18n";
import { RadioIcon } from "@/components/Icons";
import type { PublishedCrate } from "@/lib/crates";

/** Le Digger de l'accueil : on choisit un bac publié par un DJ ou un magasin, et l'écoute démarre ici, en version compacte. */
export default function HomeDigger({ crates, configured, headless = false }: { crates: PublishedCrate[]; configured: boolean; headless?: boolean }) {
  const t = useT();
  const [seller, setSeller] = useState<string | null>(null);
  const current = crates.find((c) => c.seller === seller) ?? null;

  return (
    <div className="digger-promo digger-promo-live">
      {headless ? (
        <p className="havefun-try">{t("Écouter un bac tout de suite", "Listen to a crate right now")}</p>
      ) : (
      <div className="digger-promo-head">
        <div>
          <h2 className="display">Digger</h2>
          <p>{t("Écoute les disques en vente d'un vendeur Discogs, un par un, en continu. Tu entends, tu achètes.", "Listen to a Discogs seller's records for sale, one after another, non-stop. You hear it, you buy it.")}</p>
        </div>
        <div className="digger-promo-actions">
          <Link className="btn" href="/digger">{t("Tous les bacs", "All crates")}</Link>
          <Link className="btn-ghost" href="/radio"><RadioIcon /> {t("Radio de bacs", "Crate radio")}</Link>
        </div>
      </div>
      )}

      {crates.length > 0 ? (
        <div className="digger-promo-crates" role="group" aria-label={t("Bacs publiés", "Published crates")}>
          {crates.map((c) => (
            <button key={c.seller} type="button" className={`chip${seller === c.seller ? " is-selected" : ""}`} onClick={() => setSeller(seller === c.seller ? null : c.seller)} aria-pressed={seller === c.seller}>
              ▶ {c.name}
            </button>
          ))}
        </div>
      ) : (
        <p className="hint">{t("Aucun bac publié pour l'instant. Les DJ et magasins qui renseignent leur vendeur Discogs apparaissent ici automatiquement.", "No crate published yet. DJs and shops who add their Discogs seller name appear here automatically.")}</p>
      )}

      {current && (
        <div className="digger-promo-player">
          <Digger key={current.seller} username={current.seller} configured={configured} mini />
          <p className="digger-promo-more">
            <Link href={`/digger/${encodeURIComponent(current.seller)}`} className="link">{t("Ouvrir en grand", "Open full size")} →</Link>
            {" · "}
            <Link href={`/dj/${current.slug}`} className="link">{t("Profil de", "Profile of")} {current.name}</Link>
          </p>
        </div>
      )}
    </div>
  );
}
