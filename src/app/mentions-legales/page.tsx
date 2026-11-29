import type { Metadata } from "next";
import LegalDoc, { type LegalSection } from "@/components/LegalDoc";
import { getLang } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Legal notice" : "Mentions légales" };
}

const SECTIONS: LegalSection[] = [
  {
    hFr: "Éditeur du site", hEn: "Publisher",
    fr: [
      "Le site banger-tunes.com est édité par Arthur Milleret, personne physique exerçant sous le statut de micro-entrepreneur, domiciliée à Saint-Herblain (Loire-Atlantique, France). Numéro SIRET : non attribué à ce jour.",
      "Directeur de la publication : Arthur Milleret.",
      "Contact : contact@banger-tunes.com.",
    ],
    en: [
      "The website banger-tunes.com is published by Arthur Milleret, an individual operating as a micro-entrepreneur, based in Saint-Herblain (Loire-Atlantique, France). SIRET number: not assigned yet.",
      "Publication director: Arthur Milleret.",
      "Contact: contact@banger-tunes.com.",
    ],
  },
  {
    hFr: "Hébergement et services techniques", hEn: "Hosting and technical services",
    fr: [
      "Site hébergé par Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis (vercel.com).",
      "Base de données et comptes : Supabase, région Europe de l'Ouest (Irlande).",
      "Nom de domaine et messagerie : OVH SAS, 2 rue Kellermann, 59100 Roubaix, France. Envoi des emails du site : Resend.",
    ],
    en: [
      "Site hosted by Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, United States (vercel.com).",
      "Database and accounts: Supabase, Western Europe region (Ireland).",
      "Domain name and mailbox: OVH SAS, 2 rue Kellermann, 59100 Roubaix, France. Site emails are sent through Resend.",
    ],
  },
  {
    hFr: "Nature du service", hEn: "Nature of the service",
    fr: [
      "Banger Tunes présente les disques passés par des DJ et des disquaires indépendants, en live ou en mix, avec leur prix et un lien vers l'annonce du vendeur. Banger Tunes ne vend aucun disque et n'encaisse aucun paiement de disque : les achats se font auprès du vendeur, sur Discogs ou en magasin.",
      "Les lives et les mixes sont diffusés par des lecteurs de tiers (YouTube, Mixcloud, SoundCloud) : le site ne conserve aucun fichier audio ou vidéo, seulement un lien.",
    ],
    en: [
      "Banger Tunes shows the records played by independent DJs and record shops, live or in a mix, with their price and a link to the seller's listing. Banger Tunes does not sell records and does not take payment for records: purchases are made from the seller, on Discogs or in the shop.",
      "Lives and mixes are streamed by third-party players (YouTube, Mixcloud, SoundCloud): the site stores no audio or video file, only a link.",
    ],
  },
  {
    hFr: "Marques et données de tiers", hEn: "Trademarks and third-party data",
    fr: [
      "Data provided by Discogs. Banger Tunes utilise l'API de Discogs mais n'est ni affilié à Discogs, ni parrainé ou approuvé par Discogs. Discogs est une marque de Zink Media, LLC.",
      "Banger Tunes n'est pas non plus affilié à YouTube, Mixcloud ni SoundCloud, dont les noms appartiennent à leurs propriétaires respectifs.",
    ],
    en: [
      "Data provided by Discogs. Banger Tunes uses the Discogs API but is not affiliated with, sponsored or endorsed by Discogs. Discogs is a trademark of Zink Media, LLC.",
      "Banger Tunes is also not affiliated with YouTube, Mixcloud or SoundCloud, whose names belong to their respective owners.",
    ],
  },
  {
    hFr: "Propriété intellectuelle", hEn: "Intellectual property",
    fr: [
      "Le nom, le logo et l'interface de Banger Tunes sont protégés. Les contenus publiés (profils, descriptions, listes de disques, visuels) restent la propriété de leurs auteurs, qui garantissent détenir les droits nécessaires. Les œuvres sonores et vidéo restent hébergées et diffusées par les plateformes d'origine.",
    ],
    en: [
      "The Banger Tunes name, logo and interface are protected. Published content (profiles, descriptions, record lists, visuals) remains the property of its authors, who guarantee they hold the necessary rights. Sound and video works remain hosted and streamed by the original platforms.",
    ],
  },
  {
    hFr: "Signaler un contenu", hEn: "Reporting content",
    fr: [
      "Pour demander le retrait d'un contenu ou signaler un problème, écris à contact@banger-tunes.com avec le lien de la page concernée, ce qui pose problème et en quelle qualité tu écris. Nous répondons sous 2 jours ouvrés. Les données personnelles sont traitées comme indiqué dans la politique de confidentialité.",
    ],
    en: [
      "To request the removal of content or report a problem, write to contact@banger-tunes.com with the link to the page, what the problem is and in what capacity you are writing. We reply within 2 working days. Personal data is handled as described in the privacy policy.",
    ],
  },
];

export default function Page() {
  return <LegalDoc titleFr="Mentions légales" titleEn="Legal notice" sections={SECTIONS} />;
}
