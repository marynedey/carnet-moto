# Carnet moto — notes pour Claude

App perso (en français, pensée pour Android) : entretien de la moto (graissage, nettoyage + graissage, pression des pneus) et pleins (litres, prix, km) avec bilans par mois et par année. Même architecture que `recettes-app`.

## Dépôts (compte GitHub `marynedey`)
- `carnet-moto` (ce dépôt, public pour GitHub Pages) : le code seulement, aucune donnée perso, aucun secret.
- `carnet-moto-donnees` (privé) : le fichier `carnet.csv`.

## Architecture
- PWA statique, JavaScript vanilla (modules ES), **pas de build**, pas de dépendance à l'exécution.
- L'app lit et écrit `carnet.csv` via l'API REST GitHub (contents GET/PUT), avec un jeton fine-grained limité au dépôt de données (Contents : read/write), saisi dans les réglages et gardé dans le `localStorage` du téléphone.
- Hors ligne : copie du fichier (`cm.carnet`) + opérations en attente (`cm.attente` : `ajout`, `suppr`, `import`) ; à l'envoi on relit le fichier, on rejoue les opérations, on écrit avec le sha (sur 409/422 : on relit et on rejoue).

| Fichier | Rôle |
|---|---|
| `js/carnet.js` | logique sans navigateur, testée avec `node --test` : CSV (`;`, virgule décimale), nombres et dates à la française, état d'un entretien (le nettoyage compte comme graissage), bilan carburant (consommation de plein à plein ; litres manquants estimés d'après le prix et le prix moyen du litre du carnet, affichés « ≈ »), import d'un historique venu d'ailleurs |
| `js/stockage.js` | copie locale, opérations en attente, synchronisation, réglages (`cm.config`, `cm.reglages`) |
| `js/github.js` | appels API GitHub (repris de `recettes-app`) |
| `js/app.js` | routeur par ancre et écrans : `#/`, `#/noter/<type>` (dont `autre` : garage, réparation… la note dit quoi, prix facultatif, pas de rappel), `#/modifier/<clé>` (toucher une ligne de l'historique ; op `modif`), `#/historique`, `#/bilan`, `#/reglages`, `#/importer` |
| `manifest.webmanifest` | raccourcis (appui long sur l'icône, glissables sur l'écran d'accueil) vers `#/noter/plein`, `graissage`, `nettoyage`, `pression` |
| `sw.js` | cache de l'app. Compléter `FICHIERS` quand on ajoute un fichier. |
| `outils/icones.py` | fabrique les icônes (tailles, zone sûre, coins arrondis) à partir des dessins de `icons/source/` (faits par une IA d'images, fond `#121212`) |

## Design
Noir et rouge, sobre (demandé : pas de gros texte inutile). Couleurs en variables dans `css/app.css` : fond `#121212`, cartes `#1C1C1C`, encre `#F2F2F2`, texte secondaire `#B5B5B5`, rouge des boutons et barres `#E53935`, texte rouge `#FF6B63`.

## Versions
À chaque changement publié : augmenter `VERSION` dans `js/app.js` **et** dans `sw.js` (`cm-app-X.Y.Z`), sinon le téléphone garde l'ancienne version.

## Tests
- `npm test` ; `npm run test:navigateur` (Playwright, faux GitHub qui refuse toute requête sans le bon jeton).
