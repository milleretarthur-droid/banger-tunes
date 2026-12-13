import Link from "next/link";

/** Logo « Mot nu » : banger tunes + point rouge (le voyant « live »). */
export default function Logo() {
  return (
    <Link href="/" className="logo" aria-label="Banger Tunes, accueil">
      <span>Banger <em className="logo-it">tunes</em></span><i className="logo-dot" aria-hidden="true" />
    </Link>
  );
}
