# Carnet moto

App web (installable sur Android) pour noter l'entretien de la moto et les pleins :

- **graissage de la chaîne**, **nettoyage + graissage**, **pression des pneus** : depuis combien de jours et de km, avec une barre qui se remplit jusqu'au prochain (rappels réglables, par défaut 14 j ou 500 km, 30 j ou 1 000 km, 14 j) ;
- **pleins** : litres, prix, km → bilan par mois et par année (dépense, litres, distance, consommation en L/100 km, coût aux 100 km, prix moyen du litre) ;
- **historique**, suppression d'une ligne, **import** d'un ancien historique (CSV d'Excel, de Google Sheets ou d'une autre app), **export** CSV.

Les données sont dans le fichier **`carnet.csv`** du dépôt privé [`carnet-moto-donnees`](https://github.com/marynedey/carnet-moto-donnees) : un fichier lisible, versionné, qui s'ouvre directement dans Excel (séparateur `;`, virgule décimale). L'app garde une copie sur le téléphone, marche hors ligne et envoie ce qui est en attente dès qu'il y a du réseau.

## Mise en route (une seule fois)

1. **Publier l'app** (GitHub Pages est gratuit pour un dépôt public ; ce dépôt ne contient que du code, aucune donnée) :
   - [Settings → General](https://github.com/marynedey/carnet-moto/settings) → tout en bas « Change repository visibility » → **Public** ;
   - [Settings → Pages](https://github.com/marynedey/carnet-moto/settings/pages) → Source : *Deploy from a branch*, branche **main**, dossier **/ (root)** → Save.
   - L'app est alors à l'adresse **https://marynedey.github.io/carnet-moto/** (1 à 2 minutes après).
2. **Créer un jeton** : [nouveau jeton fine-grained](https://github.com/settings/personal-access-tokens/new) → *Repository access* : **Only select repositories** → `carnet-moto-donnees` → *Permissions* : **Contents : Read and write** → Generate. (Ou modifier le jeton de l'app Recettes pour y ajouter ce dépôt.)
3. Sur le téléphone, ouvrir l'adresse dans Chrome → menu ⋮ → **Ajouter à l'écran d'accueil** (installer), puis dans l'app : ⚙ Réglages → coller le jeton → **Enregistrer et tester**.

## Un bouton par entretien sur l'écran d'accueil

Appui long sur l'icône **Moto** : les 4 raccourcis apparaissent (Plein, Graissage, Nettoyage, Pneus). On peut **glisser chacun sur l'écran d'accueil** : il devient une icône à part qui ouvre directement la saisie, kilométrage pré-rempli. Toucher **Enregistrer**, c'est noté.

## Format du fichier

```
date;type;km;litres;prix;note
2026-12-10;graissage;12100;;;
2026-12-16;plein;12450;12,5;24,3;Total
```
`type` : `plein`, `graissage`, `nettoyage` (compte aussi comme graissage), `pression`. On peut modifier le fichier à la main (sur GitHub ou dans Excel en gardant ce format) : l'app le relit à chaque ouverture.

La consommation se calcule de plein à plein (réservoir rempli à chaque fois) : litres d'un plein ÷ km depuis le plein précédent.

## Développement

PWA statique en JavaScript (modules ES, pas de build, pas de dépendance). Voir `CLAUDE.md`.

- `npm test` : tests de la logique (`js/carnet.js`).
- `npm run test:navigateur` : parcours complet dans Chromium avec un faux GitHub (nécessite Playwright).
- En local : `python3 -m http.server` puis http://localhost:8000.
