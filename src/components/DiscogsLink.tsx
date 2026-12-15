import CartIcon from "./CartIcon";

/** Caddie = lien vers Discogs : la fiche du disque (ou, à défaut, le lien connu). Texte et lien seulement, aucune image Discogs. */
export default function DiscogsLink({ releaseId, url, className = "", label }: { releaseId?: number | null; url?: string | null; className?: string; label?: string }) {
  const href = releaseId ? `https://www.discogs.com/release/${releaseId}` : url && /^https:\/\/([a-z0-9-]+\.)?discogs\.com\//i.test(url) ? url : null;
  if (!href) return null;
  const text = label ?? "Voir sur Discogs";
  return (
    <a className={`dg-link ${className}`.trim()} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${text} (nouvel onglet)`} title={text}>
      <CartIcon />
    </a>
  );
}
