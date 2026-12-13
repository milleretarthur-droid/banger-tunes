import Link from "next/link";
import type { LiveWithDj } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { safeImageUrl } from "@/lib/images";
import FavoriteButton from "./FavoriteButton";
import type { Lang } from "@/lib/lang";

export function LiveCard({ live, lang = "fr" }: { live: LiveWithDj; lang?: Lang }) {
  const cover = safeImageUrl(live.cover_url);
  return (
    <div className="card-wrap">
    <Link href={`/live/${live.id}`} className="card">
      <div className="card-art">
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="card-cover" src={cover} alt="" loading="lazy" />
        )}
        {live.status === "en_cours" && <span className="card-tag tag-live">Live</span>}
        {live.status === "a_venir" && (
          <span className="card-tag tag-soon">{formatDate(live.scheduled_at, lang)}</span>
        )}
        {live.status === "termine" && <span className="card-tag tag-soon">Replay</span>}
      </div>
      <div className="card-body">
        <div className="card-title">{live.dj?.name ?? "DJ"}</div>
        <div className="card-sub">
          {live.title}
          {live.dj?.genre ? ` · ${live.dj.genre}` : ""}
        </div>
      </div>
    </Link>
    <FavoriteButton variant="icon" className="card-fav" item={{ kind: "live", ref: live.id, title: live.title, subtitle: live.dj?.name ?? null, url: `/live/${live.id}`, djId: live.dj?.id ?? null }} />
    </div>
  );
}
