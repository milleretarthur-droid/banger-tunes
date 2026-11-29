/**
 * Pilotage : décisions à trancher, informations à fournir, livrables à valider, et lots de développement
 * qui se débloquent selon les réponses. Les réponses sont enregistrées dans la table `pilotage`.
 * Le site ne se déploie pas tout seul : quand un lot est « Prêt », la consigne générée se colle dans la
 * conversation avec Claude (CTO), qui construit et déploie après ta validation.
 */
export type Option = { v: string; label: string };
export type Decision = { key: string; agent: string; question: string; why: string; options: Option[]; reco?: string };
export type Need = { key: string; label: string; hint: string; kind: "text" | "yesno" };
export type Deliverable = { key: string; agent: string; title: string; summary: string };
export type Answers = Record<string, { answer: string | null; note: string | null }>;

export const DECISIONS: Decision[] = [
  {
    key: "d1_attribution", agent: "CEO",
    question: "D1. Afficher « Data provided by Discogs » avec lien et avis de non-affiliation ?",
    why: "Les conditions Discogs l'exigent : risque n°1 pour un effort très faible.",
    options: [{ v: "A", label: "A : partout où des données Discogs s'affichent" }, { v: "B", label: "B : discret ou absent" }], reco: "A",
  },
  {
    key: "d2_discogs_contact", agent: "CEO",
    question: "D2. Quand contacter Discogs ?",
    why: "Un plan payant exige leur accord écrit. Écrire avant d'être en règle attire leur attention au mauvais moment.",
    options: [{ v: "A", label: "A : dans 3 à 4 semaines, après correction" }, { v: "B", label: "B : tout de suite" }, { v: "C", label: "C : jamais" }], reco: "A",
  },
  {
    key: "d3_modele", agent: "CEO · CFO",
    question: "D3. Modèle économique : geler ?",
    why: "Pas de Stripe réel avant la réponse de Discogs, les pages légales et un avis professionnel.",
    options: [{ v: "A", label: "A : DJ gratuits, Stripe en test, décision à J90" }, { v: "B", label: "B : ouvrir Stripe en réel maintenant" }], reco: "A",
  },
  {
    key: "d4_engage", agent: "CEO",
    question: "D4. « Créateur engagé » = 2 contenus (≥ 5 disques à la vente) sur 30 jours + connexion sur 14 jours. Cap : 8 à 12 à J90. Validé ?",
    why: "Tout le tableau de bord chiffré en dépend. Si non, donne ta définition en note.",
    options: [{ v: "oui", label: "Oui" }, { v: "non", label: "Non (voir ma note)" }], reco: "oui",
  },
  {
    key: "d5_cible", agent: "CEO · Commercial",
    question: "D5. Prospection : qui contacter en premier ?",
    why: "Les DJ sont gratuits, publient vite et relaient. Les magasins viennent avec des preuves d'usage.",
    options: [{ v: "A", label: "A : 10 DJ" }, { v: "B", label: "B : 10 disquaires" }, { v: "C", label: "C : 5 et 5" }], reco: "A",
  },
  {
    key: "d6_lien_achat", agent: "CTO",
    question: "D6. Dans les messages et sur le site, dire clairement que le lien d'achat mène à une annonce Discogs ?",
    why: "Plus honnête envers les disquaires et cohérent avec les conditions Discogs.",
    options: [{ v: "A", label: "A : oui, le dire" }, { v: "B", label: "B : rester neutre" }], reco: "A",
  },
  {
    key: "d7_grille", agent: "CFO",
    question: "D7. Offre fondateurs : 20 magasins, 3 mois offerts, puis 7 € HT par mois garanti à vie (normal : 9 € HT par mois ou 90 € HT par an) ?",
    why: "Sert de base à la page Tarifs, publiée seulement après la réponse de Discogs.",
    options: [{ v: "oui", label: "Oui" }, { v: "non", label: "Non (voir ma note)" }], reco: "oui",
  },
  {
    key: "d8_emails_langue", agent: "CTO",
    question: "D8. Emails du site en anglais : comment ?",
    why: "La table des emails ne stocke que le français aujourd'hui.",
    options: [{ v: "A", label: "A : selon la langue du visiteur (simple)" }, { v: "B", label: "B : colonnes anglaises éditables dans l'admin" }], reco: "A",
  },
  {
    key: "d9_import_bac", agent: "CTO",
    question: "D9. Import du bac Discogs dans l'éditeur de mix (demande de zipomax) : quel niveau ?",
    why: "1 : cocher ses disques. 2 : coller une tracklist et retrouver ses disques. 3 : tout le bac d'un coup.",
    options: [{ v: "1", label: "1 : choisir dans mon bac" }, { v: "2", label: "2 : coller une tracklist" }, { v: "3", label: "3 : tout le bac" }], reco: "1",
  },
];

export const NEEDS: Need[] = [
  { key: "n_statut", label: "Ton statut (micro-entreprise, société, autre)", hint: "À valider avec ton employeur et un comptable (clause d'exclusivité du contrat cadre).", kind: "text" },
  { key: "n_editeur_nom", label: "Nom de l'éditeur (nom et prénom ou raison sociale)", hint: "Pour les mentions légales.", kind: "text" },
  { key: "n_editeur_adresse", label: "Adresse de l'éditeur", hint: "Pour les mentions légales.", kind: "text" },
  { key: "n_editeur_siret", label: "SIRET (ou « aucun »)", hint: "Pour les mentions légales.", kind: "text" },
  { key: "n_region_supabase", label: "Région de ton projet Supabase", hint: "Visible dans Supabase > Project Settings > General. Pour la page confidentialité.", kind: "text" },
  { key: "n_contact_cree", label: "La boîte contact@banger-tunes.com existe (Zimbra) ?", hint: "Tous les textes d'aide la citent.", kind: "yesno" },
  { key: "n_email_discogs", label: "Adresse email qui écrira à Discogs", hint: "Brouillon prêt dans le livrable du CFO.", kind: "text" },
  { key: "n_zipomax_ok", label: "Zipomax accepte d'être cité (messages, vidéos) ?", hint: "Sans son accord, aucun nom n'est cité.", kind: "yesno" },
  { key: "n_discogs_ok", label: "Discogs a répondu et autorise un plan payant ?", hint: "Condition pour la page Tarifs.", kind: "yesno" },
];

export const DELIVERABLES: Deliverable[] = [
  { key: "l_commercial", agent: "Directeur commercial", title: "Prospection : 15 cibles, 8 messages, relance J+4, suivi", summary: "9 cibles confirmées, 6 à vérifier. Aucun envoi tant que légal + cookies ne sont pas en ligne." },
  { key: "l_cmo", agent: "CMO", title: "Pack de contenu : 5 publications autour du Digger", summary: "Règles des communautés à vérifier avant tout post. Vidéos 1, 3, 4 : un vendeur Discogs d'accord est nécessaire." },
  { key: "l_cfo", agent: "CFO", title: "Page Tarifs, tableau financier, liste Stripe réel, email à Discogs", summary: "Point mort estimé à 6 payants (hypothèse). Page Tarifs publiée seulement après la réponse de Discogs." },
  { key: "l_service", agent: "Service client", title: "Page /aide (12 questions), emails de bienvenue, réponses-types", summary: "Textes RGPD et retrait à faire relire par un professionnel. Besoin de contact@." },
  { key: "l_ceo", agent: "Chef de cabinet", title: "Décisions, 8 indicateurs, feuille de route, compte rendu du dimanche", summary: "Cible prudente : 2 à 3 créateurs engagés à J30, 8 à 12 à J90 (hypothèses)." },
];

type Req = { label: string; ok: (a: Answers) => boolean };
const has = (k: string) => (a: Answers) => Boolean(a[k]?.answer?.trim());
const is = (k: string, v: string) => (a: Answers) => a[k]?.answer === v;
const done = (lot: string) => (a: Answers) => a[`lot_${lot}`]?.answer === "deploye";

export type Lot = { key: string; label: string; summary: string; reqs: Req[]; prompt: (a: Answers) => string };

const val = (a: Answers, k: string) => a[k]?.answer?.trim() || "(non renseigné)";
const note = (a: Answers, k: string) => (a[k]?.note?.trim() ? ` (note : ${a[k]!.note!.trim()})` : "");

export const LOTS: Lot[] = [
  {
    key: "A", label: "Lot A · Légal, cookies, mention Discogs",
    summary: "Mentions légales, CGU, confidentialité, bannière de consentement YouTube, attribution Discogs.",
    reqs: [
      { label: "D1 répondue", ok: has("d1_attribution") },
      { label: "Nom de l'éditeur", ok: has("n_editeur_nom") },
      { label: "Adresse de l'éditeur", ok: has("n_editeur_adresse") },
      { label: "contact@ créée", ok: is("n_contact_cree", "oui") },
    ],
    prompt: (a) => `CTO, lance le lot A (légal, cookies, mention Discogs). D1 attribution = ${val(a, "d1_attribution")}${note(a, "d1_attribution")}. Éditeur : ${val(a, "n_editeur_nom")}, ${val(a, "n_editeur_adresse")}, SIRET ${val(a, "n_editeur_siret")}, statut ${val(a, "n_statut")}. Supabase : ${val(a, "n_region_supabase")}. Contact : contact@banger-tunes.com. Construis sur une branche et donne-moi le lien de fusion.`,
  },
  {
    key: "B", label: "Lot B · Page /aide et emails de bienvenue",
    summary: "Page /aide FR/EN, emails de bienvenue DJ et disquaire, réponses-types.",
    reqs: [
      { label: "Livrable service client validé", ok: is("l_service", "valide") },
      { label: "contact@ créée", ok: is("n_contact_cree", "oui") },
      { label: "D8 répondue", ok: has("d8_emails_langue") },
    ],
    prompt: (a) => `CTO, lance le lot B (page /aide + emails de bienvenue). Livrable service client validé${note(a, "l_service")}. D8 emails en anglais = ${val(a, "d8_emails_langue")}. Contact : contact@banger-tunes.com. Construis sur une branche et donne-moi le lien de fusion.`,
  },
  {
    key: "C", label: "Lot C · Mesure d'usage",
    summary: "3 événements (écoute complète, saut, clic achat) pour relever les indicateurs 6 et 7. Après la bannière cookies.",
    reqs: [
      { label: "D4 validée", ok: is("d4_engage", "oui") },
      { label: "Lot A déployé", ok: done("A") },
    ],
    prompt: (a) => `CTO, lance le lot C (mesure d'usage minimale : écoute complète, saut, clic achat). Définition de « créateur engagé » validée${note(a, "d4_engage")}. Rien de personnel sans consentement. Branche + lien de fusion.`,
  },
  {
    key: "E", label: "Lot E · Importer mon bac Discogs dans un mix",
    summary: "Demande de zipomax : fin de la saisie à la main des disques d'un mix.",
    reqs: [{ label: "D9 répondue", ok: has("d9_import_bac") }],
    prompt: (a) => `CTO, lance le lot E (import du bac Discogs dans l'éditeur de mix), niveau ${val(a, "d9_import_bac")}${note(a, "d9_import_bac")}. Texte, prix et lien uniquement, jamais d'images Discogs. Branche + lien de fusion.`,
  },
  {
    key: "D", label: "Lot D · Page Tarifs",
    summary: "Texte FR/EN du CFO. À publier seulement après la réponse de Discogs.",
    reqs: [
      { label: "Livrable CFO validé", ok: is("l_cfo", "valide") },
      { label: "D7 validée", ok: is("d7_grille", "oui") },
      { label: "D3 = A (gel du modèle)", ok: is("d3_modele", "A") },
      { label: "Discogs a répondu", ok: is("n_discogs_ok", "oui") },
      { label: "Lot A déployé", ok: done("A") },
    ],
    prompt: (a) => `CTO, lance le lot D (page Tarifs). Livrable CFO validé${note(a, "l_cfo")}. Grille validée : 20 magasins fondateurs, 3 mois offerts, puis 7 € HT par mois à vie (normal 9 € HT par mois ou 90 € HT par an)${note(a, "d7_grille")}. Stripe reste en test. Branche + lien de fusion.`,
  },
  {
    key: "F", label: "Lot F · Digger par genres et radios",
    summary: "Filtre par genre, écoute continue d'une sélection. Après la mesure d'usage.",
    reqs: [{ label: "Lot C déployé", ok: done("C") }],
    prompt: () => `CTO, lance le lot F (Digger par genres et radios de magasins). Critère : enchaîner au moins 10 disques sur 3 bacs sans action manuelle. Branche + lien de fusion.`,
  },
];

export function lotState(lot: Lot, a: Answers): { status: "deploye" | "lance" | "pret" | "bloque"; missing: string[] } {
  const st = a[`lot_${lot.key}`]?.answer;
  const missing = lot.reqs.filter((r) => !r.ok(a)).map((r) => r.label);
  if (st === "deploye") return { status: "deploye", missing: [] };
  if (st === "lance") return { status: "lance", missing };
  return { status: missing.length === 0 ? "pret" : "bloque", missing };
}

export const ALL_KEYS = new Set<string>([
  ...DECISIONS.map((d) => d.key), ...NEEDS.map((n) => n.key), ...DELIVERABLES.map((d) => d.key), ...LOTS.map((l) => `lot_${l.key}`),
]);
