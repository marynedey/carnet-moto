// Parcours complet dans Chromium (format téléphone) avec un faux GitHub qui refuse toute requête sans le bon jeton.
// Lancer : npm run test:navigateur (nécessite Playwright).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const JETON = 'github_pat_test';
const CAPTURES = process.env.CAPTURES;

function serveur() {
  return new Promise(ok => {
    const s = createServer(async (req, res) => {
      const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      try { const corps = await readFile(join(RACINE, chemin === '/' ? 'index.html' : chemin)); res.writeHead(200, { 'Content-Type': TYPES[extname(chemin)] ?? 'text/html' }); res.end(corps); }
      catch { res.writeHead(404); res.end(); }
    }).listen(0, () => ok(s));
  });
}

/** Faux GitHub : les fichiers du dépôt (carnet.csv, motos.json) avec leur sha. `texte`, `sha` : ceux de carnet.csv. */
function fauxGitHub(page, depot) {
  const fichiers = {}, etat = {
    n: 0, puts: [], fichiers,
    get texte() { return fichiers['carnet.csv']?.texte ?? null; }, set texte(t) { (fichiers['carnet.csv'] ??= {}).texte = t; },
    get sha() { return fichiers['carnet.csv']?.sha ?? null; }, set sha(v) { (fichiers['carnet.csv'] ??= {}).sha = v; },
  };
  page.route('https://api.github.com/**', async route => {
    const req = route.request(), url = new URL(req.url());
    if (req.headers().authorization !== `Bearer ${JETON}`) return route.fulfill({ status: 401, json: { message: 'Bad credentials' } });
    if (url.pathname === `/repos/${depot}`) return route.fulfill({ json: { default_branch: 'main' } });
    const m = url.pathname.match(new RegExp(`^/repos/${depot}/contents/(.+)$`));
    if (m) {
      const f = fichiers[decodeURIComponent(m[1])];
      if (req.method() === 'GET') return f?.texte == null ? route.fulfill({ status: 404, json: { message: 'Not Found' } }) : route.fulfill({ json: { content: Buffer.from(f.texte).toString('base64'), sha: f.sha } });
      if (req.method() === 'PUT') {
        const b = JSON.parse(req.postData()), g = (fichiers[decodeURIComponent(m[1])] ??= { texte: null, sha: null });
        if ((b.sha ?? null) !== g.sha) return route.fulfill({ status: 409, json: { message: 'conflict' } });
        g.texte = Buffer.from(b.content, 'base64').toString(); g.sha = 'sha' + ++etat.n; etat.puts.push(b.message);
        return route.fulfill({ json: { content: { sha: g.sha } } });
      }
    }
    return route.fulfill({ status: 404, json: { message: 'Not Found' } });
  });
  return etat;
}

test('parcours : réglages, saisies, conflit, historique, bilan, import', async () => {
  const s = await serveur(), base = `http://localhost:${s.address().port}/`;
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const erreurs = []; page.on('pageerror', e => erreurs.push(e.message));
  const gh = fauxGitHub(page, 'moi/carnet');
  const photo = async nom => { if (CAPTURES) await page.screenshot({ path: join(CAPTURES, nom + '.png'), fullPage: true }); };
  try {
    await page.goto(base);
    await page.getByText('Pas encore relié à GitHub').waitFor();
    await photo('1-accueil-vide');

    // Une saisie sans connexion reste sur le téléphone.
    await page.goto(base + '#/noter/pression');
    await page.fill('input[name=km]', '12 000');
    await page.click('text=Enregistrer');
    await page.getByText('Dans 14 jours').waitFor();

    // Réglages : mauvais jeton refusé, puis le bon : la saisie en attente part.
    await page.goto(base + '#/reglages');
    await page.fill('input[name=depot]', 'https://github.com/moi/carnet');
    await page.fill('input[name=jeton]', 'faux');
    await page.click('text=Enregistrer et tester');
    await page.getByText('Jeton refusé').waitFor();
    await page.fill('input[name=jeton]', JETON);
    await page.click('text=Enregistrer et tester');
    await page.getByText('Connexion réussie').waitFor();
    assert.match(gh.texte, /^date;type;km;litres;prix;note\n\d{4}-\d{2}-\d{2};pression;12000;;;\n$/);

    // Un plein, par le raccourci : km pré-rempli, prix au litre affiché.
    await page.goto(base + '#/'); await page.goto(base + '#/noter/plein');
    assert.equal(await page.inputValue('input[name=km]'), '12000');
    assert.equal(await page.evaluate(() => document.activeElement?.name), 'km'); // le clavier s'ouvre sur le kilométrage
    await page.fill('input[name=km]', '12250');
    await page.fill('input[name=litres]', '12,5');
    await page.fill('input[name=prix]', '24,30');
    await page.getByText('Soit 1,944 € le litre').waitFor();
    await photo('2-plein');
    await page.click('text=Enregistrer');
    await page.getByText('Enregistré dans carnet.csv').waitFor();
    assert.match(gh.texte, /;plein;12250;12,5;24,3;\n$/);
    assert.equal(gh.puts.at(-1).startsWith("Plein d'essence du"), true);

    // Quelqu'un a modifié le fichier entre-temps (conflit) : la saisie est rejouée sur la nouvelle version.
    gh.texte += '2026-01-01;graissage;9000;;;depuis l\'ordinateur\n'; gh.sha = 'autre';
    await page.goto(base + '#/'); await page.goto(base + '#/noter/graissage');
    await page.click('text=Enregistrer');
    await page.getByText('Enregistré dans carnet.csv').waitFor();
    assert.match(gh.texte, /depuis l'ordinateur/);
    assert.match(gh.texte, /;graissage;12250;;;\n$/);

    // Import d'un historique de pleins.
    await page.goto(base + '#/importer');
    await page.fill('#colle', 'Date;Kilométrage;Litres;Montant\n01/11/2026;11750;13;25,00\n20/11/2026;12000;12;23,40');
    await page.getByText('2 lignes reconnues').waitFor();
    await page.click('text=Ajouter au carnet');
    await page.getByText('Novembre 2026').waitFor();
    await page.getByText('Enregistré dans carnet.csv').waitFor();
    assert.equal(gh.texte.split('\n').filter(l => l.includes(';plein;')).length, 3);
    await photo('3-historique');

    // Bilan : décembre = 1 plein, 250 km depuis le plein du 20/11, 12,5 L → 5 L/100.
    await page.goto(base + '#/bilan');
    await page.getByText('5,0 L/100 km').waitFor();
    await photo('4-bilan');

    // Accueil complet.
    await page.goto(base + '#/');
    await page.locator('.courbe').waitFor(); // tableau de bord : courbe du kilométrage
    await page.locator('.annee', { hasText: `En ${new Date().getFullYear()}, ` }).waitFor(); // l'année en une phrase
    await page.locator('.compteur-meca[aria-label^="Compteur : "]').waitFor(); // le compteur à rouleaux
    await photo('5-accueil');

    // Accueil : ce qu'il reste avant le prochain entretien.
    await page.getByText('Dans 14 jours ou 500 km').waitFor();

    // Autre entretien : une catégorie, la note est obligatoire et sert de titre dans l'historique.
    await page.click('text=Autre entretien ou frais');
    await page.locator('.categories label', { hasText: 'Fourche et suspension' }).click();
    await page.fill('input[name=km]', '12260');
    await page.fill('input[name=prix]', '180');
    await page.fill('input[name=note]', 'Joints spi de fourche');
    await page.click('text=Enregistrer');
    await page.getByText('Enregistré dans carnet.csv').waitFor();
    assert.match(gh.texte, /;suspension;12260;;180;Joints spi de fourche\n$/);

    // Modifier une ligne depuis l'historique : km corrigé, graissage → nettoyage.
    await page.goto(base + '#/historique');
    await page.getByText('Joints spi de fourche').waitFor();
    await page.locator('.entree a', { hasText: 'Chaîne graissée' }).first().click();
    await page.getByRole('heading', { name: 'Modifier' }).waitFor();
    assert.equal(await page.inputValue('input[name=km]'), '12250');
    await page.check('input[name=nettoyee]');
    await page.check('input[name=garage]');
    await page.fill('input[name=km]', '12255');
    await photo('6-modifier');
    await page.click('text=Enregistrer');
    await page.getByRole('heading', { name: 'Historique' }).waitFor();
    await page.getByText('Enregistré dans carnet.csv').waitFor();
    assert.match(gh.texte, /;nettoyage;12255;;;;oui\n/);
    await page.getByText('Garage', { exact: true }).first().waitFor();
    assert.doesNotMatch(gh.texte, /;graissage;12250;/);
    assert.equal(gh.puts.at(-1).includes('modifiée'), true);

    // La rangée des filtres, poussée tout à droite, y reste après le toucher d'un filtre (l'écran est redessiné).
    await page.evaluate(() => { const r = document.querySelector('.puces'); r.style.maxWidth = '200px'; r.scrollLeft = r.scrollWidth; });
    await page.locator('.puce').last().click();
    assert.ok(await page.evaluate(() => document.querySelector('.puces').scrollLeft) > 0);
    await page.locator('.puce', { hasText: 'Fourche et suspension' }).click();
    assert.equal(await page.locator('.entree').count(), 1);

    // Ce que coûte la moto : un frais (contrôle technique) et l'assurance du profil.
    await page.goto(base + '#/'); await page.click('text=Autre entretien ou frais');
    await page.locator('.categories label', { hasText: 'Frais' }).click();
    await page.fill('input[name=prix]', '60');
    await page.fill('input[name=note]', 'Contrôle technique');
    await page.click('text=Enregistrer');
    await page.getByText('Enregistré dans carnet.csv').waitFor();
    assert.match(gh.texte, /;frais;\d+;;60;Contrôle technique/);
    await page.goto(base + '#/moto/moto');
    await page.fill('.tarif input[name=montant]', '365');
    await page.selectOption('.tarif select[name=par]', 'an');
    await page.fill('.tarif input[name=depuis]', `${new Date().getFullYear()}-01-01`);
    await page.click('text=Enregistrer');
    await page.getByText('Enregistré dans carnet.csv').or(page.getByRole('heading', { name: 'Ma moto' })).first().waitFor();
    await page.waitForFunction(() => !document.querySelector('.sync')?.textContent.includes('Enregistrement'));
    assert.match(gh.fichiers['motos.json'].texte, /"assurances": \[\s*\{\s*"montant": 365,\s*"par": "an"/);
    await page.goto(base + '#/bilan');
    await page.locator('.postes', { hasText: 'Assurance' }).first().waitFor();
    await page.locator('.postes', { hasText: 'Autres frais' }).first().waitFor();
    await photo('9-couts');
    // Moyenne par mois : tout compris, ou seulement carburant + assurance (choix retenu).
    const moyenne = page.locator('.moyenne');
    await moyenne.locator('.postes', { hasText: 'Autres frais' }).waitFor();
    const tout = await moyenne.locator('.cout-total strong').textContent();
    await moyenne.getByText('Carburant et assurance').click();
    await moyenne.getByText('Sans les entretiens ni les autres frais').waitFor();
    assert.equal(await moyenne.locator('.postes li', { hasText: 'Autres frais' }).count(), 0);
    assert.notEqual(await moyenne.locator('.cout-total strong').textContent(), tout);
    assert.equal(await page.evaluate(() => localStorage.getItem('cm.moyenne')), 'base');
    await moyenne.getByText('Tout compris').click();

    // Carnet pour un acheteur : entretiens, catégorie, pas de prix par défaut.
    await page.goto(base + '#/fiche');
    await page.locator('.feuille td', { hasText: 'Fourche et suspension' }).getByText('Joints spi de fourche').waitFor();
    assert.equal(await page.locator('.feuille').getByText('Contrôle technique').count(), 0); // un frais n'est pas un entretien
    assert.equal(await page.locator('.dernieres li', { hasText: 'Fourche et suspension (Joints spi de fourche' }).count(), 1);
    assert.equal(await page.locator('.feuille').getByText('180').count(), 0);
    await page.getByText('Prix payés').click();
    await page.locator('.feuille').getByText('180,00 €').first().waitFor();
    await photo('7-fiche');
    // Le PDF : un vrai fichier (pas l'impression de la page), avec les polices intégrées.
    const [telechargement] = await Promise.all([page.waitForEvent('download'), page.click('text=Télécharger le PDF')]);
    assert.match(telechargement.suggestedFilename(), /^Carnet d'entretien .+\.pdf$/);
    const octetsPdf = await readFile(await telechargement.path());
    assert.equal(octetsPdf.subarray(0, 8).toString(), '%PDF-1.7');
    assert.match(octetsPdf.toString('latin1'), /\/FontFile2 /);
    assert.match(octetsPdf.toString('latin1'), /%%EOF\n$/);

    // Une 2e moto : profil dans motos.json, ses lignes avec la colonne « moto », l'accueil ne montre qu'elle.
    await page.goto(base + '#/');
    await page.click('[aria-label="Changer de moto"]');
    await page.click('text=Ajouter une moto');
    await page.fill('input[name=nom]', 'CB500');
    await page.fill('input[name=modele]', 'Honda CB500F');
    await page.click('text=Ajouter la moto');
    await page.getByRole('heading', { name: 'Mes motos' }).waitFor(); // retour à la liste, la nouvelle moto affichée
    await page.locator('.moto.active', { hasText: 'CB500' }).waitFor();
    await page.click('header [aria-label="Retour"]');
    await page.getByRole('heading', { name: 'CB500' }).waitFor();
    await page.getByText('Jamais noté').first().waitFor();
    await page.goto(base + '#/'); await page.goto(base + '#/noter/graissage');
    await page.fill('input[name=km]', '30000');
    await page.click('text=Enregistrer');
    await page.getByText('Enregistré dans carnet.csv').waitFor();
    assert.match(gh.fichiers['motos.json'].texte, /"id": "moto"[\s\S]*"id": "cb500"/);
    assert.match(gh.texte, /^date;type;km;litres;prix;note;garage;moto\n/);
    assert.match(gh.texte, /;graissage;30000;;;;;cb500\n$/);
    await page.goto(base + '#/historique');
    assert.equal(await page.locator('.entree').count(), 1);
    await photo('8-autre-moto');
    await page.goto(base + '#/motos');
    await page.locator('.moto button', { hasText: 'Ma moto' }).click();
    await page.getByRole('heading', { name: 'Historique' }).waitFor(); // choisir une moto ramène d'où l'on vient
    assert.equal(await page.locator('.entree').count(), 8);

    // Suppression d'une ligne.
    await page.goto(base + '#/historique');
    page.once('dialog', d => d.accept());
    await page.locator('[data-suppr*="pression"]').click();
    await page.getByText('Enregistré dans carnet.csv').waitFor();
    assert.doesNotMatch(gh.texte, /pression/);

    // Factures sur le NAS : le nom du fichier sur la ligne ; « Ouvrir la facture » l'ouvre si le NAS répond, sinon donne le nom.
    await page.goto(base + '#/reglages');
    await page.fill('input[name=dossier]', 'https://nas.test/Factures/');
    await page.click('text=Enregistrer l\'adresse');
    await page.goto(base + '#/historique');
    await page.locator('.entree a', { hasText: 'Contrôle technique' }).click();
    await page.getByRole('heading', { name: 'Modifier' }).waitFor();
    await page.fill('input[name=facture]', '2026 CT.pdf');
    await page.click('text=Enregistrer');
    await page.getByText('Enregistré dans carnet.csv').waitFor();
    assert.match(gh.texte, /;frais;\d+;;60;Contrôle technique;[^\n]*;2026 CT\.pdf\n/);
    await page.locator('.entree a', { hasText: 'Contrôle technique' }).locator('.a-facture').waitFor();
    let nasRepond = true;
    await page.context().route('https://nas.test/**', r => (nasRepond ? r.fulfill({ status: 401, body: '' }) : r.abort('connectionrefused')));
    await page.locator('.entree a', { hasText: 'Contrôle technique' }).click();
    const [ongletFacture] = await Promise.all([page.context().waitForEvent('page'), page.click('text=Ouvrir la facture')]);
    await ongletFacture.waitForURL('https://nas.test/Factures/2026%20CT.pdf');
    await ongletFacture.close();
    nasRepond = false;
    await page.click('text=Ouvrir la facture');
    await page.locator('dialog', { hasText: "Pas d'accès au NAS" }).getByText('2026 CT.pdf').waitFor();
    await page.click('dialog >> text=Fermer');
    await page.locator('dialog').waitFor({ state: 'detached' });
    await page.goto(base + '#/historique');

    // Date d'achat : enregistrée dans le profil ; dans l'historique, un repère puis les lignes des propriétaires précédents.
    const hier = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    await page.goto(base + '#/moto/moto');
    await page.locator('input[name=achat]').waitFor();
    await page.evaluate(() => { document.querySelector('input[name=achat]').removeAttribute('max'); });
    await page.fill('input[name=achat]', hier);
    await page.click('text=Enregistrer');
    await page.waitForFunction(() => !document.querySelector('.sync')?.textContent.includes('Enregistrement'));
    assert.match(gh.fichiers['motos.json'].texte, new RegExp(`"achat": "${hier}"`));
    await page.goto(base + '#/historique');
    assert.equal(await page.locator('.jalon').count(), 1);
    assert.ok(await page.locator('.entree.ancien').count() >= 1);
    assert.equal(await page.locator('.entree:not(.ancien)').count() + await page.locator('.entree.ancien').count(), await page.locator('.entree').count());

    // Retours : toujours à l'écran d'où l'on vient (en touchant les liens de l'app, comme sur le téléphone).
    const titre = async t => page.getByRole('heading', { name: t, exact: true }).waitFor();
    const retour = () => page.click('header [aria-label="Retour"]');
    const onglet = nom => page.click(`.onglets >> text=${nom}`);
    await page.goto(base + '#/'); await titre('Ma moto');
    await onglet('Réglages'); await titre('Réglages');
    assert.equal(await page.locator('header [aria-label="Retour"]').count(), 0); // un onglet n'a pas de bouton Retour
    await page.click('text=Mes motos'); await titre('Mes motos');
    assert.equal(await page.locator('.onglets a[aria-current="page"]').textContent(), 'Réglages'); // Mes motos : sous l'onglet Réglages
    await retour(); await titre('Réglages');
    await page.click('text=Importer un historique'); await titre('Importer un historique');
    assert.equal(await page.locator('.onglets').isVisible(), false); // pas d'onglets pendant une saisie
    await retour(); await titre('Réglages');
    await page.click('text=Mes motos'); await titre('Mes motos');
    await page.click('[aria-label="Modifier Ma moto"]'); await titre('Ma moto');
    await page.click('text=Enregistrer'); await titre('Mes motos'); // enregistrer ramène aussi d'où l'on vient
    await retour(); await titre('Réglages');
    await page.click('text=Carnet d\'entretien pour un acheteur'); await titre('Carnet pour un acheteur');
    await retour(); await titre('Réglages');
    await page.goBack(); await titre('Ma moto'); // bouton retour du téléphone sur un onglet : l'accueil
    await onglet('Historique'); await titre('Historique');
    await page.locator('.entree a').first().click(); await titre('Modifier');
    await retour(); await titre('Historique');
    await page.click('text=Carnet d\'entretien pour un acheteur'); await titre('Carnet pour un acheteur');
    await page.goBack(); await titre('Historique'); // bouton retour du téléphone
    await onglet('Bilan'); await titre('Bilan'); // d'un onglet à l'autre : pas de pile d'écrans
    await page.goBack(); await titre('Ma moto');
    await onglet('Bilan'); await titre('Bilan');
    await onglet('Moto'); await titre('Ma moto');
    assert.match(page.url(), /#\/$/);
    await page.click('[aria-label="Noter : Plein d\'essence"]'); await titre("Plein d'essence");
    // L'écran s'affiche pendant le toucher : le kilométrage a le curseur (Chrome ouvre alors le clavier).
    assert.equal(await page.evaluate(() => document.activeElement?.name), 'km');
    assert.match(page.url(), /#\/noter\/plein$/);
    await retour(); await titre('Ma moto');

    // App ouverte directement sur une saisie (raccourci de l'icône) : retour → accueil, ou Modifier → Historique.
    const p2 = await ctx.newPage(); fauxGitHub(p2, 'moi/carnet');
    await p2.goto(base + '#/noter/pression');
    await p2.getByRole('heading', { name: 'Pression des pneus' }).waitFor();
    await p2.click('header [aria-label="Retour"]');
    await p2.getByRole('heading', { name: 'Ma moto', exact: true }).waitFor();
    assert.equal(new URL(p2.url()).hash, '#/');
    await p2.close();
    const p3 = await ctx.newPage(); fauxGitHub(p3, 'moi/carnet');
    await p3.goto(base + '#/moto/moto');
    await p3.getByRole('heading', { name: 'Ma moto', exact: true }).waitFor();
    await p3.click('header [aria-label="Retour"]');
    await p3.getByRole('heading', { name: 'Mes motos' }).waitFor();
    await p3.close();

    assert.deepEqual(erreurs, []);
  } finally {
    await nav.close(); s.close();
  }
});
