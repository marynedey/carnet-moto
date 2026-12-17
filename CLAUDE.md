# Carnet moto — notes pour Claude

App perso (en français, pensée pour Android) : entretien de la moto (graissage, nettoyage + graissage, pression des pneus, avec rappels ; autres entretiens par catégorie) et pleins (litres, prix, km) avec bilans par mois et par année ; plusieurs motos ; carnet d'entretien à donner à un acheteur (PDF). Même architecture que `recettes-app`.

## Dépôts (compte GitHub `marynedey`)
- `carnet-moto` (ce dépôt, public pour GitHub Pages) : le code seulement, aucune donnée perso, aucun secret.
- `carnet-moto-donnees` (privé) : `carnet.csv` (toutes les lignes ; colonne `garage` (`oui` = fait par un garage, estampille « Garage ») et colonne `moto` en plus dès qu'il y a plusieurs motos, vide = la première) et `motos.json` (profils : id, nom, modele, annee, immat, vin, `assurances` [{ depuis, montant, par: mois|an }], `photo` (`photos/<id>.jpg` du dépôt) + `photoMaj` ; absent = une seule moto « Ma moto »).

## Architecture
- PWA statique, JavaScript vanilla (modules ES), **pas de build**, pas de dépendance à l'exécution.
- L'app lit et écrit `carnet.csv` via l'API REST GitHub (contents GET/PUT), avec un jeton fine-grained limité au dépôt de données (Contents : read/write), saisi dans les réglages et gardé dans le `localStorage` du téléphone.
- Hors ligne : copie des fichiers (`cm.carnet`, `cm.motos`) + opérations en attente (`cm.attente` : `ajout`, `suppr`, `modif`, `import` ; `cm.attente.motos` : `moto`, `moto-suppr`) ; à l'envoi on relit chaque fichier, on rejoue ses opérations, on écrit avec le sha (sur 409/422 : on relit et on rejoue). Moto affichée : `cm.moto`.
- Types de ligne : `graissage`, `nettoyage`, `pression` (rappels, `ENTRETIENS`), `plein`, et les autres entretiens dont le type est la catégorie (`LIBRES` : chaine, pneus, freins, moteur, suspension, electricite, revision, autre, et `frais` (contrôle technique, carte grise… : une dépense qui n'est pas un entretien, `estEntretien`) ; la note dit ce qui a été fait). Toute ligne peut avoir un prix. Une ligne d'un type inconnu est gardée à l'écriture mais pas affichée (une ancienne version de l'app ne doit pas effacer les lignes d'une plus récente).

| Fichier | Rôle |
|---|---|
| `js/carnet.js` | logique sans navigateur, testée avec `node --test` : CSV (`;`, virgule décimale), nombres et dates à la française, état d'un entretien (le nettoyage compte comme graissage), échéance des entretiens (« Dans 4 jours ou 350 km », « En retard de… »), profils de moto, bilan carburant (consommation de plein à plein ; litres manquants estimés d'après le prix et le prix moyen du litre du carnet, affichés « ≈ »), import d'un historique venu d'ailleurs |
| `js/tableau.js` | courbe du kilométrage de l'accueil (SVG à la largeur de la carte, projection à 30 jours au rythme des 90 derniers, repère au doigt, tableau des relevés) |
| `js/stockage.js` | copie locale, opérations en attente, synchronisation, réglages (`cm.config`, `cm.reglages`) |
| `js/github.js` | appels API GitHub (repris de `recettes-app`) |
| `js/app.js` | routeur par ancre et écrans : `#/`, `#/noter/<type>` (dont `autre` : choix de la catégorie, la note dit quoi, prix facultatif, pas de rappel), `#/modifier/<clé>` (toucher une ligne de l'historique ; op `modif`), `#/motos`, `#/moto/<id>` (profil, `nouvelle`), `#/fiche` (carnet pour un acheteur : feuille blanche, `window.print()` → PDF), `#/historique` (filtres = catégories présentes), `#/bilan`, `#/reglages`, `#/importer` |
| `manifest.webmanifest` | raccourcis (appui long sur l'icône, glissables sur l'écran d'accueil) vers `#/noter/plein`, `graissage` (« Chaîne » : une saisie, case « nettoyée aussi » → type `nettoyage`), `pression` |
| `sw.js` | cache de l'app. Compléter `FICHIERS` quand on ajoute un fichier. |
| `outils/icones.py` | fabrique les icônes (tailles, zone sûre, coins arrondis) à partir des dessins de `icons/source/` (faits par une IA d'images, fond `#121212`) |

## Navigation
Les boutons Retour (et la fin d'une saisie) reviennent à l'écran d'où l'on vient (`history.back()`), ou à l'écran parent si l'app a été ouverte directement sur celui-ci (raccourci) : `history.state.n` numérote les écrans de l'app (`retour(parent)`, `remplacer(adresse)` garde le numéro). Une nouvelle saisie met le curseur dans le kilométrage (`autofocus`). Accueil = tableau de bord : carte de la moto (photo, sinon `icons/moto-defaut.jpg`), chiffres de l'année (`chiffresAnnee`, coût `couts`), prochains entretiens (une ligne « Chaîne » avec les échéances du graissage et du nettoyage, pression, plein ; étiquettes À faire / Bientôt / À jour, `statut`), courbe du kilométrage, activité récente, ce que coûte la moto (carburant, entretiens, assurance répartie jour par jour, autres frais ; € par km). Le bilan donne les mêmes coûts par mois ou par année (`periodes`).

## Design
Noir et rouge, sobre (demandé : pas de gros texte inutile). Couleurs en variables dans `css/app.css` : fond `#121212`, cartes `#1C1C1C`, encre `#F2F2F2`, texte secondaire `#B5B5B5`, rouge des boutons et barres `#E53935`, texte rouge `#FF6B63`.

## Versions
À chaque changement publié : augmenter `VERSION` dans `js/app.js` **et** dans `sw.js` (`cm-app-X.Y.Z`), sinon le téléphone garde l'ancienne version.

## Tests
- `npm test` ; `npm run test:navigateur` (Playwright, faux GitHub qui refuse toute requête sans le bon jeton).
