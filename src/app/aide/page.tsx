import type { Metadata } from "next";
import Link from "next/link";
import { getLang, getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    title: en ? "Help" : "Aide",
    description: en ? "Answers to the most common questions about Banger Tunes." : "Les réponses aux questions les plus fréquentes sur Banger Tunes.",
  };
}

const MAIL = "contact@banger-tunes.com";

type QA = { qFr: string; qEn: string; aFr: string; aEn: string };

const FAQ: QA[] = [
  {
    qFr: "C'est quoi Banger Tunes ?",
    qEn: "What is Banger Tunes?",
    aFr: "Un site où des DJ et des disquaires indépendants montrent les vinyles qu'ils passent, en live ou en mix, avec le prix et le lien d'achat Discogs de chaque disque.",
    aEn: "A site where independent DJs and record shops show the vinyl they play, live or in a mix, with the price and the Discogs buying link for each record.",
  },
  {
    qFr: "C'est gratuit ?",
    qEn: "Is it free?",
    aFr: "Écouter, explorer et utiliser le Digger est gratuit, sans compte. Publier des mixes est gratuit. Publier des lives est payant, avec un premier live offert. Pour l'instant les paiements sont en mode test : aucun argent réel n'est débité.",
    aEn: "Listening, exploring and using the Digger is free, no account needed. Publishing mixes is free. Publishing lives is paid, with your first live free. For now payments are in test mode: no real money is charged.",
  },
  {
    qFr: "Où j'achète un disque ?",
    qEn: "Where do I buy a record?",
    aFr: "Chez le vendeur, sur Discogs : le bouton d'achat t'y emmène. Certains disques d'un magasin sont indiqués « En magasin » : ils s'achètent sur place, à l'adresse affichée sur sa page. Banger Tunes ne vend aucun disque et n'encaisse aucun paiement de disque.",
    aEn: "From the seller, on Discogs: the buy button takes you there. Some of a shop's records are marked \"In store\": you buy them at the shop, at the address shown on its page. Banger Tunes does not sell records and does not take any payment for records.",
  },
  {
    qFr: "Qui gère la livraison, les retours et les litiges ?",
    qEn: "Who handles delivery, returns and disputes?",
    aFr: "Le vendeur et Discogs, pas Banger Tunes. Contacte le vendeur depuis ta commande Discogs, puis ouvre un litige Discogs si besoin. Nous ne pouvons ni arbitrer ni rembourser un achat.",
    aEn: "The seller and Discogs, not Banger Tunes. Contact the seller from your Discogs order, then open a Discogs dispute if needed. We cannot arbitrate or refund a purchase.",
  },
  {
    qFr: "C'est quoi le Digger ?",
    qEn: "What is the Digger?",
    aFr: "Tu entres le nom d'un vendeur Discogs et tu écoutes ses disques en vente, l'un après l'autre, sans quitter la page. Les extraits viennent de YouTube. Tu achètes sur Discogs quand un disque te parle.",
    aEn: "You enter a Discogs seller's name and listen to their records for sale one after another without leaving the page. Previews come from YouTube. You buy on Discogs when a record hits.",
  },
  {
    qFr: "Pourquoi un extrait ne se lance pas, ou un bac ne s'affiche pas ?",
    qEn: "Why does a preview not play, or a crate not show up?",
    aFr: "Les extraits viennent des vidéos YouTube liées sur Discogs : tous les disques n'en ont pas, et une vidéo peut être bloquée. Un bac n'apparaît que si le vendeur existe et a des annonces publiques « For Sale ». Si tu vois « Trop de demandes », attends une minute. Toujours bloqué ? Écris-nous avec l'adresse de la page et ton navigateur.",
    aEn: "Previews come from the YouTube videos linked on Discogs: not every record has one, and a video can be blocked. A crate only appears if the seller exists and has public \"For Sale\" listings. If you see \"Too many requests\", wait a minute. Still stuck? Write to us with the page address and your browser.",
  },
  {
    qFr: "Pourquoi un disque est « Vendu » ou « Disponible », et le prix est-il fiable ?",
    qEn: "Why is a record \"Sold\" or \"Available\", and is the price reliable?",
    aFr: "Sur les lives et les mixes, c'est le DJ ou le magasin qui indique l'état et le prix. Il peut y avoir du retard. La disponibilité et le prix qui comptent sont ceux de l'annonce Discogs : vérifie-les avant d'acheter.",
    aEn: "On lives and mixes, the DJ or shop sets the status and price themselves, so it can lag. The availability and price that count are those on the Discogs listing: check them before you buy.",
  },
  {
    qFr: "Comment publier un mix ?",
    qEn: "How do I publish a mix?",
    aFr: "Crée un compte, puis dans Mon espace > Mes mixes colle le lien de ton mix Mixcloud, SoundCloud ou YouTube (les liens courts on.soundcloud.com ne marchent pas). Ajoute tes disques dans l'ordre, avec leur lien Discogs. L'heure de passage est facultative : elle permet à l'auditeur de sauter au disque.",
    aEn: "Create an account, then in My space > My mixes paste the link to your Mixcloud, SoundCloud or YouTube mix (short on.soundcloud.com links do not work). Add your records in order, with their Discogs link. The start time is optional: it lets listeners jump straight to the record.",
  },
  {
    qFr: "Comment créer un compte DJ ou magasin, et publier un live ?",
    qEn: "How do I create a DJ or shop account and publish a live?",
    aFr: "Sur « Connexion », crée un compte avec ton email et un mot de passe (8 caractères minimum), puis clique sur le lien de confirmation reçu par email. Dans Mon espace, choisis « DJ » ou « Magasin de vinyles » (un magasin ajoute son adresse). Le tuto complet est dans le Guide.",
    aEn: "On \"Log in\", create an account with your email and a password (8 characters minimum), then click the confirmation link sent by email. In My space, choose \"DJ\" or \"Record shop\" (a shop adds its address). The full walkthrough is in the Guide.",
  },
  {
    qFr: "Comment être prévenu quand un DJ passe en live ?",
    qEn: "How do I get notified when a DJ goes live?",
    aFr: "Sur la page du DJ ou du magasin, clique sur « Être prévenu », saisis ton email et confirme-le. Tu reçois un seul email par jour, le matin, qui liste les lives des 30 prochaines heures. Chaque email contient un lien pour te désinscrire en un clic.",
    aEn: "On the DJ's or shop's page, click \"Get notified\", enter your email and confirm it. You get at most one email a day, in the morning, listing the lives of the next 30 hours. Every email has a one-click unsubscribe link.",
  },
  {
    qFr: "Comment supprimer mon compte ou mes données ?",
    qEn: "How do I delete my account or my data?",
    aFr: `Écris à ${MAIL} depuis l'adresse de ton compte, avec « Suppression » en objet. Nous gardons le minimum : ton email, ton profil public (nom, ville, adresse pour un magasin) et, pour les alertes, ton email d'abonné. Nous répondons au plus tard sous un mois. Certaines données peuvent être conservées si la loi l'impose.`,
    aEn: `Write to ${MAIL} from your account's email address, with "Deletion" as the subject. We keep the minimum: your email, your public profile (name, city, a shop's address) and, for alerts, your subscriber email. We reply within one month at the latest. Some data may be kept where the law requires it.`,
  },
  {
    qFr: "Je veux faire retirer un mix ou un contenu, ou signaler un problème. Que faire ?",
    qEn: "I want a mix or content removed, or to report a problem. What do I do?",
    aFr: `Écris à ${MAIL} avec le lien de la page concernée, ce qui pose problème et pourquoi tu es concerné. Nous répondons sous 2 jours ouvrés. Les fichiers audio restent chez Mixcloud, SoundCloud ou YouTube : pense aussi à les signaler à la plateforme d'origine.`,
    aEn: `Write to ${MAIL} with the link to the page, what the problem is and why you are concerned. We reply within 2 working days. The audio files stay on Mixcloud, SoundCloud or YouTube: please also report them to the original platform.`,
  },
];

export default async function AidePage() {
  const { t } = await getT();
  return (
    <div className="regie">
      <h1 className="display">{t("Aide", "Help")}</h1>
      <p className="muted" style={{ margin: "10px 0 24px" }}>
        {t("Une question ? La réponse est probablement ici. Sinon, écris à ", "A question? The answer is probably here. If not, write to ")}
        <a className="link" href={`mailto:${MAIL}`}>{MAIL}</a>.
      </p>
      <div className="faq">
        {FAQ.map((x, i) => (
          <details key={i} className="faq-item">
            <summary>{t(x.qFr, x.qEn)}</summary>
            <p>{t(x.aFr, x.aEn)}</p>
            {i === 8 && <p><Link className="link" href="/guide">{t("Ouvrir le Guide", "Open the Guide")} →</Link></p>}
          </details>
        ))}
      </div>
      <p className="muted" style={{ marginTop: 28, fontSize: 13 }}>
        {t("Banger Tunes n'est pas affilié à Discogs, Mixcloud, SoundCloud ni YouTube. Data provided by Discogs.", "Banger Tunes is not affiliated with Discogs, Mixcloud, SoundCloud or YouTube. Data provided by Discogs.")}
      </p>
    </div>
  );
}
