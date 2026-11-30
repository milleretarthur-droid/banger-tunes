import type { Metadata } from "next";
import LegalDoc, { type LegalSection } from "@/components/LegalDoc";
import { getLang } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Privacy policy" : "Politique de confidentialité" };
}

const SECTIONS: LegalSection[] = [
  {
    hFr: "Qui est responsable de tes données", hEn: "Who is responsible for your data",
    fr: ["Arthur Milleret, éditeur du site banger-tunes.com (Saint-Herblain, France), contact : contact@banger-tunes.com."],
    en: ["Arthur Milleret, publisher of banger-tunes.com (Saint-Herblain, France), contact: contact@banger-tunes.com."],
  },
  {
    hFr: "Les données que nous traitons", hEn: "The data we process",
    fr: [
      "Compte créateur (DJ ou magasin) : adresse email et mot de passe (conservé sous forme chiffrée par notre prestataire d'authentification), profil public (nom, genre musical, ville et ses coordonnées, adresse d'un magasin, lien Discogs, visuels), contenus publiés (lives, mixes, listes de disques avec prix et liens). Base : exécution du service.",
      "Alertes live : adresse email de la personne abonnée, après confirmation par email, jusqu'à désinscription. Base : consentement.",
      "Emails du site : confirmation d'alerte, alertes de live, bienvenue des créateurs. Base : exécution du service ou consentement.",
      "Paiements des créateurs (lives payants) : traités par Stripe ; le Site ne conserve aucun numéro de carte. Pour l'instant les paiements sont en mode test.",
      "Journaux techniques (adresse IP, pages demandées) conservés par l'hébergeur pour la sécurité et le bon fonctionnement. Base : intérêt légitime.",
      "Le Digger lit l'inventaire public d'un vendeur Discogs ; il ne crée aucun compte pour l'auditeur.",
    ],
    en: [
      "Creator account (DJ or shop): email address and password (kept in encrypted form by our authentication provider), public profile (name, music genre, city and its coordinates, a shop's address, Discogs link, visuals), published content (lives, mixes, record lists with prices and links). Basis: performance of the service.",
      "Live alerts: the subscriber's email address, after email confirmation, until unsubscribing. Basis: consent.",
      "Site emails: alert confirmation, live alerts, creator welcome. Basis: performance of the service or consent.",
      "Creators' payments (paid lives): handled by Stripe; the Site stores no card number. For now payments are in test mode.",
      "Technical logs (IP address, pages requested) kept by the host for security and proper operation. Basis: legitimate interest.",
      "The Digger reads a Discogs seller's public inventory; it creates no account for the listener.",
    ],
  },
  {
    hFr: "Qui reçoit les données", hEn: "Who receives the data",
    fr: [
      "Nos prestataires techniques : Supabase (comptes et base de données, région Europe de l'Ouest, Irlande), Vercel (hébergement, États-Unis), Resend (envoi d'emails, États-Unis), OVH (messagerie et nom de domaine, France), Stripe (paiements). Pour les transferts hors de l'Union européenne, nous nous appuyons sur les garanties prévues par le RGPD (clauses contractuelles types ou cadre de protection des données applicable).",
      "Le contenu public (profils, lives, mixes, disques) est visible de tous. Nous ne vendons aucune donnée personnelle.",
    ],
    en: [
      "Our technical providers: Supabase (accounts and database, Western Europe region, Ireland), Vercel (hosting, United States), Resend (email sending, United States), OVH (mailbox and domain name, France), Stripe (payments). For transfers outside the European Union, we rely on the safeguards provided by the GDPR (standard contractual clauses or the applicable data protection framework).",
      "Public content (profiles, lives, mixes, records) is visible to everyone. We do not sell any personal data.",
    ],
  },
  {
    id: "cookies",
    hFr: "Cookies et lecteurs externes", hEn: "Cookies and external players",
    fr: [
      "Strictement nécessaires (sans consentement) : le choix de langue (cookie bt_lang), la session de connexion des créateurs et le mémo de ton choix sur les lecteurs (stockage local de ton navigateur).",
      "Sur accord uniquement : les lecteurs YouTube, Mixcloud et SoundCloud qui diffusent les lives, les mixes et les extraits du Digger. Ces services peuvent déposer des cookies et reçoivent ton adresse IP. Avant ton accord, rien n'est chargé depuis ces services, et un encart te propose d'autoriser le lecteur. Ton choix est conservé 6 mois et peut être changé à tout moment avec « Gérer les cookies » en bas de page.",
      "Mesure d'usage, sur accord uniquement : quand tu as cliqué « Accepter », le Digger compte de façon anonyme les écoutes menées jusqu'au bout, les sauts de disque et les clics sur « Acheter ». Rien de personnel n'est enregistré (ni adresse IP, ni identifiant, ni cookie) : seulement le type d'événement, le vendeur dont le bac est écouté et le jour. Si tu refuses, rien n'est compté.",
      "Les liens vers Discogs, vers les annonces et vers les plateformes sont de simples liens : leurs propres règles s'appliquent une fois sur leur site.",
    ],
    en: [
      "Strictly necessary (no consent needed): the language choice (bt_lang cookie), creators' login session and the memo of your choice about players (local storage in your browser).",
      "With your consent only: the YouTube, Mixcloud and SoundCloud players that stream lives, mixes and Digger previews. These services may set cookies and receive your IP address. Before your consent nothing is loaded from these services, and a box offers to allow the player. Your choice is kept for 6 months and can be changed at any time with “Cookie settings” at the bottom of the page.",
      "Usage measurement, with your consent only: once you have clicked “Accept”, Digger anonymously counts fully played tracks, record skips and clicks on “Buy”. Nothing personal is stored (no IP address, no identifier, no cookie): only the event type, the seller whose crate is played and the day. If you decline, nothing is counted.",
      "Links to Discogs, to listings and to platforms are plain links: their own rules apply once you are on their site.",
    ],
  },
  {
    hFr: "Combien de temps", hEn: "For how long",
    fr: [
      "Compte et contenus : jusqu'à la suppression du compte. Abonnement aux alertes : jusqu'à la désinscription (un lien dans chaque email). Journaux techniques : durée fixée par l'hébergeur. Certaines données peuvent être conservées plus longtemps si la loi l'impose.",
    ],
    en: [
      "Account and content: until the account is deleted. Alert subscription: until unsubscribing (a link in every email). Technical logs: duration set by the host. Some data may be kept longer where the law requires it.",
    ],
  },
  {
    hFr: "Tes droits", hEn: "Your rights",
    fr: [
      "Tu peux demander l'accès à tes données, leur rectification, leur effacement, la limitation ou l'opposition au traitement, et leur portabilité, et retirer ton consentement à tout moment. Écris à contact@banger-tunes.com depuis l'adresse de ton compte : nous répondons au plus tard sous un mois. Pour supprimer ton compte, indique « Suppression » en objet.",
      "Si tu estimes que tes droits ne sont pas respectés, tu peux saisir la CNIL (cnil.fr).",
    ],
    en: [
      "You may request access to your data, its rectification, erasure, restriction or objection to processing, and portability, and withdraw your consent at any time. Write to contact@banger-tunes.com from your account's email address: we reply within one month at the latest. To delete your account, put “Deletion” as the subject.",
      "If you believe your rights are not respected, you may lodge a complaint with the CNIL (cnil.fr).",
    ],
  },
];

export default function Page() {
  return <LegalDoc titleFr="Politique de confidentialité" titleEn="Privacy policy" sections={SECTIONS} />;
}
