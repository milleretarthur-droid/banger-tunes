import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import FollowButton from "@/components/FollowButton";
import BackButton from "@/components/BackButton";
import { PinIcon } from "@/components/Icons";
import { LiveCard } from "@/components/LiveCard";
import { MixCard } from "@/components/MixCard";
import { parseSellerUsername } from "@/lib/discogs-url";
import { getDjBySlug, getLivesOfDj, getMixesOfDj } from "@/lib/data";
import { safeImageUrl } from "@/lib/images";
import { safeHttpsUrl } from "@/lib/urls";
import { getLang, getT } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const dj = await getDjBySlug(slug);
  const en = (await getLang()) === "en";
  return { title: dj ? dj.name : en ? "Profile not found" : "Profil introuvable" };
}

export default async function DjPage({ params }: Props) {
  const { slug } = await params;
  const { lang, t } = await getT();
  const dj = await getDjBySlug(slug);
  if (!dj) notFound();

  const lives = await getLivesOfDj(dj.id);
  const mixes = await getMixesOfDj(dj.id);
  const enCours = lives.filter((l) => l.status === "en_cours");
  const aVenir = lives
    .filter((l) => l.status === "a_venir")
    .sort((a, b) => (a.scheduled_at ?? "9999").localeCompare(b.scheduled_at ?? "9999"));
  const replays = lives.filter((l) => l.status === "termine");
  const discogs = safeHttpsUrl(dj.discogs_url);
  const seller = dj.discogs_url ? parseSellerUsername(dj.discogs_url) : null;

  const photo = safeImageUrl(dj.photo_url);

  return (
    <div className="section dj-page">
      <BackButton fallback="/explorer" />
      <div className="dj-layout">
        <div className="dj-main">
          <p className="panel-label">{dj.kind === "store" ? t("Magasin de vinyles", "Record shop") : "DJ"}</p>
          <h1 className="display" style={{ fontSize: "clamp(36px,6vw,64px)" }}>{dj.name}</h1>
          <p className="muted" style={{ margin: "8px 0 16px" }}>
            {[dj.genre, dj.city].filter(Boolean).join(" · ")}
          </p>
          {dj.kind === "store" && dj.address && (
            <p className="muted" style={{ margin: "-8px 0 16px" }}><PinIcon /> {dj.address}</p>
          )}
          <div className="control-meta dj-actions" style={{ marginBottom: 12 }}>
            {seller && (
              <Link className="btn dj-primary" href={`/digger/${encodeURIComponent(seller)}`}>
                ▶ {t("Écouter le bac", "Listen to the crate")}
              </Link>
            )}
            <FollowButton djId={dj.id} djName={dj.name} className={seller ? "btn-ghost" : "btn"} />
            {discogs && (
              <a className="btn-ghost" href={discogs} target="_blank" rel="noopener noreferrer">
                {t("Boutique en ligne", "Online shop")} ↗
              </a>
            )}
          </div>

          {enCours.length > 0 && (
            <section className="dj-section">
              <h2 className="display">{t("En direct", "Live now")}</h2>
              <div className="grid">{enCours.map((l) => <LiveCard key={l.id} live={l} lang={lang} />)}</div>
            </section>
          )}

          {aVenir.length > 0 && (
            <section className="dj-section">
              <h2 className="display">{t("À venir", "Coming up")}</h2>
              <div className="grid">{aVenir.map((l) => <LiveCard key={l.id} live={l} lang={lang} />)}</div>
            </section>
          )}

          {mixes.length > 0 && (
            <section className="dj-section">
              <h2 className="display">Mixes</h2>
              <div className="grid">{mixes.map((m) => <MixCard key={m.id} mix={m} />)}</div>
            </section>
          )}

          {replays.length > 0 && (
            <section className="dj-section">
              <h2 className="display">Replays</h2>
              <div className="grid">{replays.map((l) => <LiveCard key={l.id} live={l} lang={lang} />)}</div>
            </section>
          )}

          {enCours.length === 0 && aVenir.length === 0 && (
            <p className="muted dj-quiet">{t("Aucun live prévu. Suis ce DJ pour être prévenu du prochain.", "No live planned. Follow this DJ to get notified of the next one.")}</p>
          )}
        </div>

        {(dj.bio || photo) && (
        <aside className="dj-aside" aria-label={t("Présentation", "About")}>
          <div className="about-card">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="about-photo" src={photo} alt={`${t("Visuel de", "Picture of")} ${dj.name}`} />
            ) : (
              <span className="about-initial" aria-hidden>{dj.name.slice(0, 1).toUpperCase()}</span>
            )}
            <div className="about-text">
              <h2 className="about-title">{t("À propos", "About")}</h2>
              {dj.bio && <p>{dj.bio}</p>}
            </div>
          </div>
        </aside>
        )}
      </div>
    </div>
  );
}
