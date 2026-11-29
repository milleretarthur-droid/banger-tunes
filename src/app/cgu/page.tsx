import type { Metadata } from "next";
import LegalDoc, { type LegalSection } from "@/components/LegalDoc";
import { getLang } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Terms of use" : "Conditions d'utilisation" };
}

const SECTIONS: LegalSection[] = [
  {
    hFr: "Objet", hEn: "Purpose",
    fr: ["Les présentes conditions encadrent l'utilisation du site banger-tunes.com (le « Site »), édité par Arthur Milleret (voir les mentions légales). En utilisant le Site, tu les acceptes."],
    en: ["These terms govern the use of the website banger-tunes.com (the “Site”), published by Arthur Milleret (see the legal notice). By using the Site, you accept them."],
  },
  {
    hFr: "Le service", hEn: "The service",
    fr: [
      "Le Site permet d'écouter des lives et des mixes de DJ et de disquaires indépendants, d'explorer les disques qu'ils passent, d'écouter le bac Discogs d'un vendeur (le « Digger ») et, pour les créateurs, de publier leurs lives, mixes et listes de disques.",
      "Écouter, explorer et utiliser le Digger est gratuit, sans compte. La publication de mixes est gratuite. La publication de lives est payante, avec un premier live offert, selon les conditions affichées sur la page Tarifs. Tant que les paiements sont en mode test, aucun argent réel n'est débité.",
    ],
    en: [
      "The Site lets you listen to lives and mixes by independent DJs and record shops, explore the records they play, listen to a Discogs seller's crate (the “Digger”) and, for creators, publish their lives, mixes and record lists.",
      "Listening, exploring and using the Digger is free, no account needed. Publishing mixes is free. Publishing lives is paid, with a first live free, under the conditions shown on the Pricing page. While payments are in test mode, no real money is charged.",
    ],
  },
  {
    hFr: "Achat des disques", hEn: "Buying records",
    fr: [
      "Banger Tunes ne vend aucun disque et n'est partie à aucune vente. L'achat se fait auprès du vendeur, sur Discogs ou en magasin, aux conditions du vendeur et de Discogs. La livraison, les retours et les litiges relèvent du vendeur et de Discogs.",
      "Les prix et les statuts « Vendu » ou « Disponible » affichés peuvent présenter un retard : l'annonce du vendeur fait foi.",
    ],
    en: [
      "Banger Tunes sells no records and is not a party to any sale. Purchases are made from the seller, on Discogs or in the shop, under the terms of the seller and Discogs. Delivery, returns and disputes are the responsibility of the seller and Discogs.",
      "Displayed prices and “Sold” or “Available” statuses may lag: the seller's listing prevails.",
    ],
  },
  {
    hFr: "Comptes créateurs", hEn: "Creator accounts",
    fr: [
      "Un compte DJ ou magasin se crée avec une adresse email valide et un mot de passe que tu gardes confidentiel. Tu es responsable de l'activité de ton compte et de l'exactitude des informations que tu publies (profil, adresse d'un magasin, prix, disponibilité).",
    ],
    en: [
      "A DJ or shop account is created with a valid email address and a password you keep confidential. You are responsible for your account's activity and for the accuracy of what you publish (profile, a shop's address, prices, availability).",
    ],
  },
  {
    hFr: "Contenus publiés", hEn: "Published content",
    fr: [
      "Tu ne publies que des contenus dont tu es l'auteur ou pour lesquels tu as les droits, et tu n'indiques que des liens vers des mixes et des vidéos que tu as le droit de partager. Sont interdits : les contenus illicites, trompeurs, haineux, portant atteinte aux droits de tiers ou à la vie privée.",
      "Tu nous accordes le droit d'afficher ces contenus sur le Site pour fournir le service. Le Site ne stocke aucun fichier audio ou vidéo : seuls des liens vers des plateformes tierces sont enregistrés.",
      "Banger Tunes peut retirer un contenu ou suspendre un compte qui ne respecte pas ces conditions, notamment après un signalement motivé adressé à contact@banger-tunes.com.",
    ],
    en: [
      "You only publish content you authored or have the rights to, and only link to mixes and videos you are entitled to share. Prohibited: unlawful, misleading or hateful content, and content infringing third-party rights or privacy.",
      "You grant us the right to display this content on the Site to provide the service. The Site stores no audio or video file: only links to third-party platforms are recorded.",
      "Banger Tunes may remove content or suspend an account that does not comply with these terms, notably after a reasoned report sent to contact@banger-tunes.com.",
    ],
  },
  {
    hFr: "Services de tiers", hEn: "Third-party services",
    fr: [
      "Le Site s'appuie sur Discogs (données publiques d'inventaire, avec la mention « Data provided by Discogs »), YouTube, Mixcloud et SoundCloud (lecteurs), Supabase, Vercel, Resend et Stripe. Leurs conditions propres s'appliquent à leurs services. Une indisponibilité d'un service tiers peut limiter le Site.",
    ],
    en: [
      "The Site relies on Discogs (public inventory data, with the “Data provided by Discogs” credit), YouTube, Mixcloud and SoundCloud (players), Supabase, Vercel, Resend and Stripe. Their own terms apply to their services. An outage of a third-party service may limit the Site.",
    ],
  },
  {
    hFr: "Responsabilité", hEn: "Liability",
    fr: [
      "Le Site est fourni tel quel, sans garantie de disponibilité continue. Banger Tunes n'est pas responsable des contenus publiés par les créateurs, des achats conclus auprès de tiers, ni des dommages indirects, dans les limites permises par la loi. Rien dans ces conditions ne limite les droits que la loi reconnaît aux consommateurs.",
    ],
    en: [
      "The Site is provided as is, with no guarantee of continuous availability. Banger Tunes is not responsible for content published by creators, purchases made from third parties, or indirect damages, within the limits permitted by law. Nothing in these terms limits the rights the law gives to consumers.",
    ],
  },
  {
    hFr: "Données personnelles", hEn: "Personal data",
    fr: ["Le traitement des données personnelles est décrit dans la politique de confidentialité."],
    en: ["The processing of personal data is described in the privacy policy."],
  },
  {
    hFr: "Modification, droit applicable et contact", hEn: "Changes, governing law and contact",
    fr: [
      "Ces conditions peuvent évoluer ; la date de mise à jour figure en haut de page. Elles sont régies par le droit français. En cas de litige, une solution amiable est recherchée d'abord, en écrivant à contact@banger-tunes.com ; les consommateurs peuvent aussi recourir à un médiateur de la consommation et saisir les tribunaux compétents.",
    ],
    en: [
      "These terms may change; the update date is shown at the top of the page. They are governed by French law. In case of a dispute, an amicable solution is sought first by writing to contact@banger-tunes.com; consumers may also use a consumer mediator and apply to the competent courts.",
    ],
  },
];

export default function Page() {
  return <LegalDoc titleFr="Conditions d'utilisation" titleEn="Terms of use" sections={SECTIONS} />;
}
