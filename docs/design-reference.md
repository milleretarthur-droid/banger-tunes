# Banger Tunes : référence de design (validée par Arthur le 2026-12-20)

Le vinyle qui joue se vend. Banger Tunes : lives de DJ et de disquaires, Digger (écouter le bac d'un vendeur Discogs), Radio de bacs et Swapper (échange de vinyles).

Ce fichier est la **référence de design** : on le valide une fois, ensuite chaque page est construite et publiée en le respectant. Un écart se discute ici, pas dans le code.

## 1. Principes

1. **Une page, une action principale.** Un seul bouton plein rouge visible par écran. Tout le reste est contour ou texte.
2. **Un écran = une tâche.** Ce qu'on fait (écouter, acheter, choisir) est devant ; le reste est un niveau en dessous (filtres, détails).
3. **Aucun élément ne se chevauche ni ne bouge.** Chaque bloc a sa place dans une grille fixe ; pas de texte sous un bouton, pas d'animation posée sur un lecteur.
4. **Les colonnes sont alignées.** Prix, numéros et boutons ont une largeur fixe : les lignes d'une liste se lisent en colonnes.
5. **Une seule façon de faire chaque chose.** Un seul bouton Acheter (pas un panier à côté du bouton Acheter), un seul style de ligne de liste, un seul jeu d'icônes.
6. **Pas d'emoji, pas de dégradé, pas d'ombre.** Icônes à trait uniforme (2 px, bouts arrondis). Les couleurs restent celles de Banger Tunes.

## 2. Couleurs

Fond `bg` (#0e0e0c), cartes `surface`, texte `paper`, texte secondaire `paper-dim`, action `red`, prix `gold`. Texte sur rouge : `on-red` (noir), jamais blanc. Détail de chaque valeur dans l'onglet Couleurs.

- Le rouge n'est jamais utilisé comme couleur de texte courant : il marque l'action, la lecture en cours, un état actif.
- Un état ne repose jamais sur la couleur seule : coche, trait ou libellé en plus.

## 3. Typographie

Titres en Anton, majuscules, un seul par page (`display-xl` sur PC, `display-lg` sur mobile). Texte en Inter. Étiquettes, prix et compteurs en Space Mono.

- Le titre est suivi d'**une** ligne de contexte en `mono-label` (ex. « 117 DISQUES EN VENTE »), séparée de 8 px.
- Aucune taille de texte sous 11 px ; champs de saisie à 16 px minimum.

## 4. Espacements et grille

Échelle 4 / 8 / 12 / 16 / 24 / 32 / 48. Marges de page : 16 px sur mobile, 32 px sur PC. Largeur maximale du contenu : 1100 px. Écart entre deux blocs : 24 px. Sur PC, deux colonnes (écart 48 px) quand la page a un lecteur et une liste.

## 5. Boutons et zones tactiles

- Tout ce qui se touche fait **44 × 44 px au minimum** ; le bouton principal de l'écran fait 48 px de haut ; le bouton lecture 64 px.
- Deux boutons voisins : 8 px d'écart. Trois icônes d'action ou plus : tous de la même taille.
- Boutons à icône seule : libellé accessible obligatoire (`aria-label`).
- Un bouton garde la même place dans tous les états (jamais de saut de mise en page).

## 6. Pages types

- Digger : page d'un bac (section 8)
- Les autres pages (accueil, Explorer, live, DJ, Radio, Swapper, compte) suivent les mêmes composants ; leurs mises en page seront ajoutées ici au fur et à mesure de leur validation.

## 7. Liste de contrôle avant publication

Chaque page est vérifiée sur ce fichier, en 390 px et en 1280 px :
- [ ] Un seul bouton plein rouge à l'écran.
- [ ] Zones tactiles ≥ 44 px (mesurées).
- [ ] Aucun chevauchement, aucun texte coupé, pas de défilement horizontal.
- [ ] Prix et boutons alignés d'une ligne à l'autre.
- [ ] Une seule mention « Données fournies par Discogs » (pied de page).
- [ ] Contrastes ≥ 4,5:1 (3:1 pour les contours et icônes).
- [ ] Textes en français, sans emoji.

## 8. Valeurs

### Couleurs
- `bg` #0e0e0c : Fond de toutes les pages.
- `surface` #17160f : Cartes et blocs posés sur le fond (maximum un niveau d'empilement).
- `surface-raised` #1f1d14 : Survol d'une ligne, carte active.
- `line` #2a2820 : Filets entre lignes, bordure des cartes.
- `line-strong` #55524a : Bordure des champs et des boutons secondaires (3:1 minimum sur le fond).
- `paper` #f2ede3 : Texte principal et titres.
- `paper-dim` #a9a496 : Texte secondaire, légendes, étiquettes mono.
- `red` #ff3b24 : Action principale de l'écran (une seule par écran), lecture en cours, état actif.
- `on-red` #0e0e0c : Texte sur fond red (le blanc n'atteint pas 4,5:1).
- `gold` #e8b94a : Prix, chiffres clés, pastilles d'information, focus clavier.

### Espacements, rayons, zones tactiles
- `space-1` 4px : Écart minimal entre une icône et son texte.
- `space-2` 8px : Écart entre deux boutons voisins.
- `space-3` 12px : Marge intérieure d'une ligne de liste.
- `space-4` 16px : Marge des pages sur mobile, marge intérieure d'une carte.
- `space-5` 24px : Écart entre deux blocs d'une page.
- `space-6` 32px : Marge des pages sur PC.
- `space-7` 48px : Écart entre deux colonnes sur PC.
- `radius-sm` 6px : Boutons, champs, pastilles.
- `radius-md` 12px : Cartes et blocs.
- `radius-round` 50% : Boutons ronds du lecteur (précédent, play, suivant).
- `tap` 44px : Hauteur et largeur minimales de tout bouton, lien ou ligne cliquable.
- `tap-primary` 48px : Hauteur du bouton principal de l'écran.
- `tap-play` 64px : Diamètre du bouton lecture / pause.

### Polices
Titres : Anton (majuscules). Texte : Inter. Étiquettes, prix, compteurs : Space Mono.

---

# Digger : page d'un bac

Page `/digger/<vendeur>` : on écoute les disques en vente d'un vendeur Discogs, un par un, et on achète quand ça plaît. Cette mise en page remplace l'actuelle, qui superpose des éléments (commandes de lecture sur le texte de mentions) et aligne mal prix et boutons.

## Structure, de haut en bas (mobile 390 px)

1. **Retour** : flèche 44 × 44 px, en haut à gauche.
2. **En-tête** : titre « LE BAC DE ZIPOMAX » (`display-lg`, sur 2 lignes si besoin), puis dessous, 8 px plus bas, `mono-label` « 117 DISQUES EN VENTE ». À droite du titre, sur la même ligne que lui : bouton **Suivre** (contour, 44 px).
3. **Lecteur** : vidéo 16:9 pleine largeur, collée sous l'en-tête et qui reste visible en défilant (sticky). Rien n'est posé dessus. Avant le premier lancement : un bouton principal **Lancer l'écoute** (48 px, rouge) centré sous la vidéo.
4. **Disque en cours** : une carte `surface`, marge intérieure 16 px.
   - ligne 1 : `mono-label` du disque (label, année), 
   - ligne 2 : nom du disque (`title`) à gauche, prix (`mono-num`, or) à droite, alignés sur la même ligne,
   - ligne 3 : artiste · état (`body-sm`, `paper-dim`),
   - ligne 4 : **Acheter · 269,00 €** (rouge, 48 px, prend la largeur restante) + cœur (48 × 48) + ajouter à une playlist (48 × 48),
   - ligne 5 : lien « Détails sur ce disque » (44 px de haut).
   Il n'y a **pas** d'icône panier à côté : Acheter est le seul lien vers Discogs de la carte.
5. **Commandes de lecture** : une rangée centrée sous la carte, jamais sur du texte : début · précédent · **lecture** (64 px, rond, papier) · suivant · fin, avec 16 px d'écart ; boutons ronds de 48 px.
6. **Barre d'outils** : `mono-label` « DANS LE BAC · 117 » à gauche, bouton **Filtres** (contour, 44 px, icône filtre) à droite. Les filtres actifs s'affichent en pastilles dessous.
7. **Liste** : une ligne par disque (voir RecordRow).
8. **Pied de page** : la note « Les extraits viennent de YouTube… » en `body-sm`, sous la liste, jamais superposée.

## Version PC (1280 px)

Deux colonnes de 1100 px au total, écart 48 px.
- **Colonne gauche (≈ 600 px), fixe à l'écran** : lecteur, carte du disque en cours, commandes de lecture. 
- **Colonne droite (≈ 450 px)** : barre d'outils puis la liste, qui défile seule sur toute la hauteur de la fenêtre.
- L'en-tête (titre, ligne de contexte, Suivre) occupe toute la largeur au-dessus des deux colonnes.

## Règles

- Cliquer une ligne la lit dans le lecteur : plus de poignée de déplacement, plus de bouton panier par ligne.
- La ligne en cours est marquée par un trait rouge à gauche **et** son numéro remplacé par une icône de lecture.
- Aucun élément n'est positionné « par-dessus » un autre ; pas de disque vinyle animé sur le lecteur.
- Le titre ne passe jamais sous la ligne de contexte : la ligne de contexte est un bloc à part.
- Un seul bouton rouge plein : **Lancer l'écoute** avant lecture, **Acheter** ensuite.


---
Version visuelle (maquettes et aperçus des composants) : https://claude.ai/artifact/N8tMdgeuJfWk6XLgSNDuxq
Règle de travail : toute nouvelle page ou modification d'interface suit ce fichier ; un écart se discute ici d'abord.
