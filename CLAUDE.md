# Carnet moto — notes pour Claude

App perso (en français, pensée pour Android) : entretien de la moto (graissage, nettoyage + graissage, pression des pneus, avec rappels ; autres entretiens par catégorie) et pleins (litres, prix, km) avec bilans par mois et par année ; plusieurs motos ; carnet d'entretien à donner à un acheteur (PDF). Même architecture que `recettes-app`.

## Dépôts (compte GitHub `marynedey`)
- `carnet-moto` (ce dépôt, public pour GitHub Pages) : le code seulement, aucune donnée perso, aucun secret.
- `carnet-moto-donnees` (privé) : `carnet.csv` (toutes les lignes ; colonne `garage` (`oui` = fait par un garage, estampille « Garage ») et colonne `moto` en plus dès qu'il y a plusieurs motos, vide = la première ; colonne `facture` = nom du fichier de la facture dans le dossier du NAS ; une colonne inconnue est gardée telle quelle à l'écriture, `autres`) et `motos.json` (profils : id, nom, modele, annee, immat, vin, `achat` (date d'achat AAAA-MM-JJ : les lignes d'avant sont celles des propriétaires précédents, `avantAchat`), `assurances` [{ depuis, montant, par: mois|an }], `photo` (`photos/<id>.jpg` du dépôt) + `photoMaj` ; absent = une seule moto « Ma moto »).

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
| `js/app.js` | routeur par ancre et écrans : `#/`, `#/noter/<type>` (dont `autre` : choix de la catégorie, la note dit quoi, prix facultatif, pas de rappel), `#/modifier/<clé>` (toucher une ligne de l'historique ; op `modif`), `#/motos`, `#/moto/<id>` (profil, `nouvelle`), `#/fiche` (carnet pour un acheteur : aperçu à l'écran + « Partager le PDF » / « Télécharger le PDF », même contenu `modeleFiche`), `#/historique` (filtres = catégories présentes), `#/bilan`, `#/reglages`, `#/importer` |
| `js/pdf.js` | le carnet pour un acheteur en **vrai PDF** A4 (pas l'impression de la page : ni adresse ni date du navigateur), écrit à la main sans bibliothèque : polices Barlow intégrées (`fonts/*.ttf`, sous-ensembles Windows-1252 faits avec fontTools, chargés à la demande), photo JPEG de la moto, compteur à rouleaux, tampons « Garage » violets un peu penchés, en-tête de tableau répété, « Page N sur M ». Testé avec `node --test` (table des objets, polices, découpage du texte). |
| `manifest.webmanifest` | raccourcis (appui long sur l'icône, glissables sur l'écran d'accueil) vers `#/noter/plein`, `graissage` (« Chaîne » : une saisie, case « nettoyée aussi » → type `nettoyage`), `pression` |
| `sw.js` | cache de l'app. Compléter `FICHIERS` quand on ajoute un fichier. |
| `outils/icones.py` | fabrique les icônes (tailles, zone sûre, coins arrondis) à partir des dessins de `icons/source/` (faits par une IA d'images, fond `#121212`) |

## Navigation
Les boutons Retour (et la fin d'une saisie) reviennent à l'écran d'où l'on vient (`history.back()`), ou à l'écran parent si l'app a été ouverte directement sur celui-ci (raccourci) : `history.state.n` numérote les écrans de l'app (`retour(parent)`, `remplacer(adresse)` garde le numéro). Une nouvelle saisie met le curseur dans le kilométrage (`autofocus`). Accueil = tableau de bord : carte de la moto (photo, sinon `icons/moto-defaut.jpg`, compteur à rouleaux), l'année en une phrase (`chiffresAnnee`, coût `couts`), À prévoir (une ligne « Chaîne » avec les échéances du graissage et du nettoyage, pneus, plein ; état À faire / Bientôt / À jour, `statut` ; toucher une ligne = la noter), activité récente, courbe du kilométrage, ce que coûte la moto (carburant, entretiens, assurance répartie jour par jour, autres frais ; € par km). Le bilan donne les mêmes coûts par mois ou par année (`periodes`), précédés de la moyenne par mois depuis l'achat (`coutMoyenMois`), « Tout compris » ou « Carburant et assurance » (choix retenu : `cm.moyenne`). **Date d'achat** (profil) : coûts, km, chiffres de l'année et bilan ne comptent que ce qui est depuis l'achat (`aMoi`, `kmPeriode` part du premier relevé après l'achat, assurance depuis l'achat ; la courbe du kilométrage de l'accueil aussi) ; l'historique montre un repère « Achetée le … » puis les lignes « Propriétaire précédent » ; le carnet pour un acheteur garde tout (avec « Propriétaire actuel depuis le … » et un séparateur).

## Factures
Les factures (scans) ne vont **pas** sur GitHub (noms et adresses des anciens propriétaires) : elles restent sur le NAS de l'utilisatrice. Claude les lit (envoyées dans la conversation, ou dossier partagé depuis son ordinateur par Remote Control) et en tire les lignes du carnet (date, km, opération, prix, garage, `facture` = nom du fichier), comme pour l'historique des pleins.
Dans l'app : Réglages, « Dossier des factures » (adresse du dossier sur le NAS, gardée sur le téléphone seulement : `cm.factures`) ; une ligne avec facture a une icône dans l'historique et un bouton « Ouvrir la facture » dans Modifier (`ouvrirFacture` : on frappe au dossier en `no-cors`, 4 s au plus ; s'il répond, la facture s'ouvre dans un nouvel onglet (`adresseFacture`), sinon une fenêtre « Pas d'accès au NAS » donne le nom du fichier, « Copier le nom », « Essayer quand même »). Une adresse en http ne peut pas être vérifiée depuis l'app (servie en https) : il faut passer par « Essayer quand même ».

## Design (refait en 1.7.0 selon les skills apple-design, ui-ux-pro-max et frontend-design)
- Clair ou sombre **selon le téléphone** (pas de réglage dans l'app). Couleurs en variables dans `css/app.css`, contraste noté à côté de chacune (tout texte ≥ 4,5:1 dans les deux modes) : fond aluminium `#ECEEF1` / noir, cellules blanches / `#1A1C1F`, encre `#16191D`, texte secondaire `#5B636E` / `#A4ABB5`.
- Accent : **l'encre violette des tampons de garage** (`#5B3FA8` ; sombre `#6A50C8` en fond, `#B7A6FF` en texte) pour les boutons, les liens et l'estampille « Garage » (tampon penché). Le rouge, l'ambre et le vert ne servent qu'à l'état des rappels (À faire, Bientôt, À jour), toujours avec un mot et une icône.
- Titres et nombres en **Barlow Condensed** (auto-hébergée dans `fonts/`, licence OFL), le reste en police du système.
- Signature : le **compteur kilométrique à rouleaux** sur la carte de la moto (chiffres qui tournent une fois à l'ouverture, pas avec « réduire les animations »). L'année en une phrase plutôt qu'en tuiles de chiffres.
- Listes groupées (cellules sur le fond), **barre d'onglets** Moto / Historique / Bilan / Réglages (à gauche à partir de 900 px), cachée pendant une saisie ; un onglet n'a pas de bouton Retour, passer d'un onglet à l'autre ne fait pas de pile (le retour du téléphone ramène à l'accueil). Mes motos est rangé sous Réglages, le carnet pour un acheteur sous Historique.
- Zones touchables ≥ 44 px ; pas de « → », pas de « · » entre les infos, pas de majuscules pour les étiquettes. Tient à 320 px de large avec le texte à 200 %.

## Versions
À chaque changement publié : augmenter `VERSION` dans `js/app.js` **et** dans `sw.js` (`cm-app-X.Y.Z`), sinon le téléphone garde l'ancienne version.

## Tests
- `npm test` ; `npm run test:navigateur` (Playwright, faux GitHub qui refuse toute requête sans le bon jeton).
