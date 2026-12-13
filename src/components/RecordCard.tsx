import Link from "next/link";
import { playableSource, type PlayedRecord } from "@/lib/records";
import RecordPlayButton from "@/components/RecordPlayButton";
import type { Lang } from "@/lib/lang";
import { safeImageUrl } from "@/lib/images";
import { safeHttpsUrl } from "@/lib/urls";
import CartIcon from "@/components/CartIcon";
import { PlayIcon } from "@/components/NavIcons";

const playsLabel = (n: number, lang: Lang) => (lang === "en" ? `${n} play${n > 1 ? "s" : ""}` : `${n} passage${n > 1 ? "s" : ""}`);

/** Pochette du disque, ou une pochette neutre à défaut. */
function Sleeve({ cover }: { cover: string | null }) {
  return cover ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="rec-cover-img" src={cover} alt="" loading="lazy" />
  ) : (
    <span className="rec-cover-blank" aria-hidden>
      <span>Banger <em className="logo-it">tunes</em></span><i />
    </span>
  );
}

/** Carte de l'accueil : la pochette, et le vinyle qui en sort. */
export function RecordCard({ record, rank, lang = "fr" }: { record: PlayedRecord; rank?: number; lang?: Lang }) {
  const cover = safeImageUrl(record.coverUrl);
  const buy = safeHttpsUrl(record.discogsUrl);
  const href = `/disque/${encodeURIComponent(record.key)}`;
  const playable = playableSource(record);
  return (
    <div className="rec-card">
      <Link href={href} className="rec-art" aria-label={`${record.title} — ${record.artist}`}>
        <span className="rec-vinyl" aria-hidden>
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" loading="lazy" />
          )}
        </span>
        <span className="rec-sleeve">
          <Sleeve cover={cover} />
        </span>
        {rank != null && <span className="rec-rank">{rank}</span>}
      </Link>
      <Link href={href} className="rec-title">{record.title}</Link>
      <div className="rec-sub">{record.artist} · {playsLabel(record.plays, lang)}</div>
      <div className="rec-actions">
        {playable ? (
          <RecordPlayButton source={playable.source} start={playable.start} label={lang === "en" ? "Listen" : "Écouter"} />
        ) : (
          <Link href={href} className="rec-play">
            <PlayIcon />
            {lang === "en" ? "Listen" : "Écouter"}
          </Link>
        )}
        {buy && (
          <a href={buy} target="_blank" rel="noopener noreferrer" className="rec-buy" aria-label={lang === "en" ? "Buy" : "Acheter"}>
            <CartIcon />
          </a>
        )}
      </div>
    </div>
  );
}

/** Ligne du classement « Les plus écoutés ». */
export function RecordRow({ record, rank, lang = "fr" }: { record: PlayedRecord; rank: number; lang?: Lang }) {
  const cover = safeImageUrl(record.coverUrl);
  return (
    <li>
      <Link href={`/disque/${encodeURIComponent(record.key)}`} className={`rec-row${rank === 1 ? " is-first" : ""}`}>
        <span className="rec-row-rank">{rank}</span>
        <span className="rec-row-cover">
          <Sleeve cover={cover} />
        </span>
        <span className="rec-row-text">
          <span className="rec-row-title">{record.title}</span>
          <span className="rec-row-sub">{record.artist} · {playsLabel(record.plays, lang)}</span>
        </span>
        <span className="rec-row-play" aria-hidden>
          <PlayIcon />
        </span>
      </Link>
    </li>
  );
}
