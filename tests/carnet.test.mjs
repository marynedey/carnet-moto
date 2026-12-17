import { test } from 'node:test';
import assert from 'node:assert/strict';
import { echeance, lireMotos, appliquerMotos, deLaMoto, motoPourEcrire, nouvelId, MOTO_DEFAUT, lireNombre, lireDate, lireCarnet, ecrireCarnet, appliquer, cle, etat, bilanCarburant, bilansPar, lireHistorique, dernierKm, REGLAGES_DEFAUT, coutMoyenMois } from '../js/carnet.js';

test('nombres à la française', () => {
  assert.equal(lireNombre('12,5'), 12.5);
  assert.equal(lireNombre('12 450'), 12450);
  assert.equal(lireNombre('12.450'), 12450);
  assert.equal(lireNombre('1.234,50 €'), 1234.5);
  assert.equal(lireNombre('24.30'), 24.3);
  assert.equal(lireNombre('13 L'), 13);
  assert.equal(lireNombre(''), null);
  assert.equal(lireNombre('abc'), null);
});

test('dates', () => {
  assert.equal(lireDate('2026-12-16'), '2026-12-16');
  assert.equal(lireDate('16/12/2026'), '2026-12-16');
  assert.equal(lireDate('3/1/25'), '2025-01-03');
  assert.equal(lireDate('31/02/2026'), null);
  assert.equal(lireDate('hier'), null);
});

test('le carnet se relit à l’identique, trié par date', () => {
  const entrees = [
    { date: '2026-12-16', type: 'plein', km: 12450, litres: 12.5, prix: 24.3, note: 'Total; autoroute' },
    { date: '2026-12-10', type: 'graissage', km: 12100, litres: null, prix: null, note: '' },
  ];
  const texte = ecrireCarnet(entrees);
  assert.equal(texte.split('\n')[1], '2026-12-10;graissage;12100;;;');
  assert.equal(texte.split('\n')[2], '2026-12-16;plein;12450;12,5;24,3;"Total; autoroute"');
  assert.deepEqual(lireCarnet(texte), [entrees[1], entrees[0]]);
});

test('ajout, suppression et import sans doublon', () => {
  const a = { date: '2026-12-01', type: 'pression', km: 12000, litres: null, prix: null, note: '' };
  const b = { date: '2026-12-02', type: 'plein', km: 12100, litres: 10, prix: 20, note: '' };
  let r = appliquer([], [{ op: 'ajout', entree: a }, { op: 'ajout', entree: b }]);
  assert.equal(r.length, 2);
  r = appliquer(r, [{ op: 'suppr', cle: cle(a) }]);
  assert.deepEqual(r, [b]);
  r = appliquer(r, [{ op: 'import', entrees: [a, b] }]);
  assert.equal(r.length, 2);
});

test('état d’un entretien : jours, km, à faire ; le nettoyage compte comme graissage', () => {
  const e = [
    { date: '2026-12-01', type: 'nettoyage', km: 12000 },
    { date: '2026-12-10', type: 'plein', km: 12300, litres: 12, prix: 22 },
  ];
  const g = etat(e, 'graissage', REGLAGES_DEFAUT, '2026-12-08');
  assert.equal(g.derniere.type, 'nettoyage');
  assert.equal(g.jours, 7);
  assert.equal(g.kmDepuis, 300);
  assert.equal(g.aFaire, false);
  assert.equal(etat(e, 'graissage', REGLAGES_DEFAUT, '2026-12-15').aFaire, true); // 14 jours
  assert.equal(etat([...e, { date: '2026-12-11', type: 'plein', km: 12600 }], 'graissage', REGLAGES_DEFAUT, '2026-12-11').aFaire, true); // 600 km > 500
  assert.equal(etat(e, 'pression', REGLAGES_DEFAUT, '2026-12-08').aFaire, true); // jamais faite
  assert.equal(dernierKm(e), 12300);
});

test('carburant : consommation de plein à plein, par mois et par année', () => {
  const e = [
    { date: '2026-11-28', type: 'plein', km: 10000, litres: 14, prix: 26 },
    { date: '2026-12-05', type: 'plein', km: 10250, litres: 12.5, prix: 23.75 },
    { date: '2026-12-15', type: 'plein', km: 10500, litres: 12.5, prix: 25 },
  ];
  const dec = bilanCarburant(e, d => d.startsWith('2026-12'));
  assert.equal(dec.pleins, 2);
  assert.equal(dec.litres, 25);
  assert.equal(dec.prix, 48.75);
  assert.equal(dec.km, 500);
  assert.equal(dec.conso, 5);
  assert.equal(dec.cout100, 9.75);
  const mois = bilansPar(e, 'mois');
  assert.deepEqual(mois.map(m => m.periode), ['2026-12', '2026-11']);
  assert.equal(mois[1].conso, null); // le premier plein n'a pas de plein d'avant
  assert.equal(bilansPar(e, 'annee')[0].pleins, 3);
});

test('carburant : litres manquants estimés d’après le prix et le prix moyen du litre', () => {
  const e = [
    { date: '2026-06-01', type: 'plein', km: 1000, litres: null, prix: 20 },
    { date: '2026-06-10', type: 'plein', km: 1400, litres: null, prix: 20 },
    { date: '2026-06-20', type: 'plein', km: 1800, litres: 10, prix: 20 },
  ];
  const b = bilanCarburant(e);
  assert.equal(b.km, 800);
  assert.equal(b.litres, 30);    // 20 € à 2 €/L → 10 L estimés, deux fois
  assert.equal(b.estime, true);
  assert.equal(b.litresNotes, 10);
  assert.equal(b.pleinsAvecLitres, 1);
  assert.equal(b.conso, 2.5);    // (10 estimés + 10) L sur 800 km
  assert.equal(b.cout100, 5);    // 40 € sur 800 km
  assert.equal(b.prixLitre, 2);  // seulement le plein complet
  const sansPrix = bilanCarburant(e.map(x => ({ ...x, prix: null })));
  assert.equal(sansPrix.estime, false);
  assert.equal(sansPrix.conso, 2.5); // 10 L sur les 400 km du dernier plein
  assert.equal(bilanCarburant(e.slice(2)).estime, false);
});

test('modifier une ligne, autre entretien', () => {
  const a = { date: '2026-12-07', type: 'nettoyage', km: 23375, litres: null, prix: null, note: '' };
  const b = { date: '2026-12-08', type: 'autre', km: null, litres: null, prix: 180, note: 'Joints spi; tension chaîne' };
  let e = appliquer([], [{ op: 'ajout', entree: a }, { op: 'ajout', entree: b }]);
  e = appliquer(e, [{ op: 'modif', cle: cle(a), entree: { ...a, km: 23380, type: 'graissage' } }]);
  assert.deepEqual(e.map(x => [x.type, x.km]), [['graissage', 23380], ['autre', null]]);
  assert.equal(appliquer(e, [{ op: 'modif', cle: cle(a), entree: a }])[0].km, 23380); // l'ancienne ligne n'existe plus : rien
  const relu = lireCarnet(ecrireCarnet(e));
  assert.deepEqual(relu[1], b); // le « ; » de la note est protégé
  assert.equal(etat(relu, 'graissage', REGLAGES_DEFAUT, '2026-12-10').derniere.date, '2026-12-07'); // un « autre » ne compte pas comme graissage
});

test('import d’un historique venu d’ailleurs', () => {
  const csv = 'Date,Kilométrage,Litres,Montant (€)\n05/12/2026,10250,"12,5",23.75\n15/12/2026,10500,12.5,25\nligne vide,,,';
  const r = lireHistorique(csv);
  assert.equal(r.entrees.length, 2);
  assert.equal(r.ignorees, 1);
  assert.deepEqual(r.entrees[0], { date: '2026-12-05', type: 'plein', km: 10250, litres: 12.5, prix: 23.75, note: '' });
  const r2 = lireHistorique('date;type;km\n2026-03-01;Graissage chaîne;8000\n2026-03-02;pression pneus;8100\n2026-03-03;Pneu arrière;8200\n2026-03-04;Vidange;8300\n2026-03-05;Tension chaîne;8400');
  assert.deepEqual(r2.entrees.map(e => e.type), ['graissage', 'pression', 'pneus', 'moteur', 'chaine']);
});

test('échéance : ce qu’il reste avant le prochain entretien', () => {
  const R = { graissage: { jours: 14, km: 500 }, nettoyage: { jours: 30, km: 1000 }, pression: { jours: 14, km: null } };
  const e = [
    { date: '2026-12-07', type: 'nettoyage', km: 23375, note: '' },
    { date: '2026-12-08', type: 'pression', km: 23400, note: '' },
    { date: '2026-12-13', type: 'plein', km: 23525, litres: null, prix: 16.89, note: '' },
  ];
  assert.equal(echeance(etat(e, 'graissage', R, '2026-12-17')), 'Dans 4 jours ou 350 km');
  assert.equal(echeance(etat(e, 'nettoyage', R, '2026-12-17')), 'Dans 20 jours ou 850 km');
  assert.equal(echeance(etat(e, 'pression', R, '2026-12-21')), 'Dans 1 jour');
  assert.equal(echeance(etat(e, 'pression', R, '2026-12-22')), "À faire aujourd'hui");
  assert.equal(echeance(etat(e, 'graissage', R, '2026-12-24')), 'En retard de 3 jours');
  const loin = [...e, { date: '2026-12-25', type: 'plein', km: 24000, note: '' }];
  assert.equal(echeance(etat(loin, 'graissage', R, '2026-12-25')), 'En retard de 4 jours et 125 km');
  assert.equal(echeance(etat([], 'graissage', R, '2026-12-25')), 'Jamais noté');
});

test('plusieurs motos : profils, colonne « moto », lignes de chaque moto', () => {
  assert.deepEqual(appliquerMotos(lireMotos(''), []), [MOTO_DEFAUT]);
  // Ajouter une 2e moto sans avoir touché à la première : la première reste en tête (ses lignes n'ont pas de colonne moto).
  let M = appliquerMotos([], [{ op: 'moto', moto: { id: 'cb500', nom: 'CB500' } }]);
  assert.deepEqual(M.map(m => m.id), ['moto', 'cb500']);
  M = appliquerMotos(M, [{ op: 'moto', moto: { id: 'moto', nom: 'MT-07', modele: 'Yamaha MT-07' } }]);
  assert.equal(M[0].nom, 'MT-07');
  assert.equal(nouvelId('CB 500 F', M), 'cb-500-f');
  assert.equal(nouvelId('CB500', M), 'cb500-2');
  assert.equal(motoPourEcrire('moto', M), undefined);
  const lignes = [
    { date: '2026-12-01', type: 'graissage', km: 100, litres: null, prix: null, note: '' },
    { date: '2026-12-02', type: 'graissage', km: 5000, litres: null, prix: null, note: '', moto: 'cb500' },
  ];
  const csv = ecrireCarnet(lignes);
  assert.match(csv, /^date;type;km;litres;prix;note;moto\n2026-12-01;graissage;100;;;;\n2026-12-02;graissage;5000;;;;cb500\n$/);
  assert.deepEqual(lireCarnet(csv), lignes);
  assert.equal(deLaMoto(lignes, 'moto', M).length, 1);
  const futur = lireCarnet('date;type;km\n2026-12-01;vidange-boite;100\n');
  assert.equal(futur.length, 1); // gardée à la relecture et à l'écriture…
  assert.match(ecrireCarnet(futur), /vidange-boite/);
  assert.equal(deLaMoto(futur, 'moto', M).length, 0); // …mais pas affichée
  assert.equal(deLaMoto(lignes, 'cb500', M)[0].km, 5000);
  assert.notEqual(cle(lignes[0]), cle({ ...lignes[0], moto: 'cb500' }));
  assert.doesNotMatch(ecrireCarnet(lignes.slice(0, 1)), /moto/); // une seule moto : pas de colonne
  assert.equal(appliquerMotos(M, [{ op: 'moto-suppr', id: 'cb500' }]).length, 1);
  assert.equal(appliquerMotos([MOTO_DEFAUT], [{ op: 'moto-suppr', id: 'moto' }]).length, 1); // jamais zéro moto
});

test('fait par le garage : colonne « garage » seulement si elle sert', () => {
  const l = [
    { date: '2026-05-07', type: 'moteur', km: null, litres: null, prix: null, note: 'Vidange moteur', garage: true },
    { date: '2026-05-08', type: 'graissage', km: 100, litres: null, prix: null, note: '' },
  ];
  const csv = ecrireCarnet(l);
  assert.match(csv, /^date;type;km;litres;prix;note;garage\n2026-05-07;moteur;;;;Vidange moteur;oui\n2026-05-08;graissage;100;;;;\n$/);
  assert.deepEqual(lireCarnet(csv), l);
  assert.notEqual(cle(l[0]), cle({ ...l[0], garage: undefined }));
  assert.doesNotMatch(ecrireCarnet(l.slice(1)), /garage/);
  const deux = ecrireCarnet([{ ...l[0], moto: 'cb' }]);
  assert.match(deux, /^date;type;km;litres;prix;note;garage;moto\n.*;oui;cb\n$/);
});

test('tableau de bord : relevés, km par jour, chiffres de l’année, statut', async () => {
  const { relevesKm, kmParJour, chiffresAnnee, statut } = await import('../js/carnet.js');
  const e = [
    { date: '2025-12-20', type: 'plein', km: 18000, prix: 20, note: '' },
    { date: '2026-05-07', type: 'moteur', km: null, note: 'Vidange', garage: true },
    { date: '2026-05-07', type: 'freins', km: null, note: 'Purge', garage: true },
    { date: '2026-05-20', type: 'plein', km: 18696, prix: 22.5, note: '' },
    { date: '2026-06-06', type: 'plein', km: 19038, prix: 14.39, note: '' },
    { date: '2026-06-06', type: 'graissage', km: 19030, note: '' },
    { date: '2026-06-10', type: 'pression', km: 18000, note: 'faute de frappe' }, // retour en arrière : ignoré
  ];
  assert.deepEqual(relevesKm(e), [{ date: '2025-12-20', km: 18000 }, { date: '2026-05-20', km: 18696 }, { date: '2026-06-06', km: 19038 }]);
  assert.equal(Math.round(kmParJour(relevesKm(e)) * 10) / 10, 20.1); // 342 km en 17 jours
  assert.equal(kmParJour([{ date: '2026-01-01', km: 1 }]), null);
  assert.deepEqual(chiffresAnnee(e, '2026'), { km: 1038, entretiens: 4, garage: 1, carburant: 36.89 });
  assert.equal(statut({ derniere: null }), 'retard');
  assert.equal(statut({ derniere: {}, aFaire: false, part: 0.8 }), 'bientot');
  assert.equal(statut({ derniere: {}, aFaire: false, part: 0.2 }), 'ok');
});

test('ce que coûte la moto : assurance répartie, postes, coût au km', async () => {
  const { coutAssurance, couts, periodes, bornes, estEntretien } = await import('../js/carnet.js');
  assert.deepEqual(bornes('2026-02'), ['2026-02-01', '2026-02-28']);
  const T = [{ depuis: '2026-01-01', montant: 365, par: 'an' }, { depuis: '2026-07-01', montant: 36.5, par: 'mois' }];
  assert.equal(coutAssurance(T, '2026-01-01', '2026-01-31'), 31);       // 1 € par jour
  assert.equal(coutAssurance(T, '2026-07-01', '2026-07-10'), 12);       // 36,5 × 12 / 365 = 1,2 € par jour
  assert.equal(coutAssurance(T, '2025-12-01', '2025-12-31'), 0);        // avant le contrat
  assert.equal(coutAssurance([], '2026-01-01', '2026-12-31'), 0);
  const moto = { id: 'moto', assurances: [{ depuis: '2026-01-01', montant: 365, par: 'an' }] };
  const e = [
    { date: '2026-03-01', type: 'plein', km: 1000, prix: 20, note: '' },
    { date: '2026-03-10', type: 'moteur', km: null, prix: 120, note: 'Vidange', garage: true },
    { date: '2026-03-15', type: 'frais', km: null, prix: 60, note: 'Contrôle technique' },
    { date: '2026-03-31', type: 'plein', km: 1500, prix: 20, note: '' },
  ];
  assert.equal(estEntretien(e[2]), false);
  const c = couts(e, moto, '2026-03', '2026-12-17');
  assert.deepEqual({ ...c, parKm: Math.round(c.parKm * 1000) / 1000 }, { carburant: 40, entretiens: 120, assurance: 31, frais: 60, total: 251, km: 500, parKm: 0.502 });
  assert.equal(couts(e, moto, '2026', '2026-04-10').assurance, 100); // l'assurance s'arrête à aujourd'hui
  assert.deepEqual(periodes(e, moto, 'mois', '2026-04-10'), ['2026-04', '2026-03', '2026-02', '2026-01']);
  assert.deepEqual(periodes(e, moto, 'annee', '2026-04-10'), ['2026']);
});

test("date d'achat : ce qui est avant appartient aux propriétaires précédents et ne compte pas dans mes coûts", async () => {
  const { couts, chiffresAnnee, periodes, avantAchat, kmPeriode } = await import('../js/carnet.js');
  const moto = { id: 'moto', achat: '2026-04-02', assurances: [{ depuis: '2026-01-01', montant: 365, par: 'an' }] };
  const e = [
    { date: '2025-06-10', type: 'moteur', km: 15000, prix: 150, note: 'Vidange (ancien propriétaire)', garage: true },
    { date: '2026-03-20', type: 'pneus', km: 19500, prix: 120, note: 'Pneu avant (ancien propriétaire)' },
    { date: '2026-04-10', type: 'plein', km: 20000, litres: 10, prix: 20 },
    { date: '2026-04-30', type: 'plein', km: 20300, litres: 10, prix: 20 },
    { date: '2026-05-07', type: 'freins', km: 20400, prix: 60, note: 'Purge' },
  ];
  assert.equal(avantAchat(e[1], moto), true);
  assert.equal(avantAchat(e[2], moto), false);
  assert.equal(avantAchat(e[1], { id: 'x' }), false); // sans date d'achat, tout est à moi
  const c = couts(e, moto, '2026', '2026-05-31');
  assert.equal(c.entretiens, 60); // pas le pneu de mars
  assert.equal(c.carburant, 40);
  assert.equal(c.assurance, 60); // du 2 avril au 31 mai : 60 jours à 1 € (pas depuis janvier)
  assert.equal(c.km, 400); // depuis le premier relevé après l'achat (pas depuis 19 500)
  assert.equal(kmPeriode(e, '2026', moto), 400);
  assert.deepEqual(chiffresAnnee(e, '2026', moto), { km: 400, entretiens: 1, garage: 0, carburant: 40 });
  assert.deepEqual(periodes(e, moto, 'mois', '2026-05-31'), ['2026-05', '2026-04']);
  assert.equal(couts(e, { id: 'x' }, '2026', '2026-05-31').entretiens, 180); // sans date d'achat : tout compte
});

test('facture (nom du fichier sur le NAS) et colonnes inconnues gardées', async () => {
  const { lireCarnet, ecrireCarnet, appliquer, cle } = await import('../js/carnet.js');
  const texte = 'date;type;km;litres;prix;note;garage;facture;atelier\n2025-09-02;pneus;17100;;95;Pneu avant;oui;2025-09-02 Garage Dupont.pdf;Dupont\n2026-05-07;plein;20000;9;18;;;;\n';
  const E = lireCarnet(texte);
  assert.equal(E[0].facture, '2025-09-02 Garage Dupont.pdf');
  assert.deepEqual(E[0].autres, { atelier: 'Dupont' });
  assert.equal(E[1].facture, undefined);
  assert.equal(ecrireCarnet(E), texte); // relu puis réécrit : identique
  // Modifier une ligne garde ses colonnes inconnues ; changer la facture change la clé.
  const modif = appliquer(E, [{ op: 'modif', cle: cle(E[0]), entree: { ...E[0], autres: undefined, facture: 'pneu.pdf' } }]);
  assert.equal(modif[0].facture, 'pneu.pdf');
  assert.deepEqual(modif[0].autres, { atelier: 'Dupont' });
  assert.notEqual(cle(modif[0]), cle(E[0]));
  // Sans facture nulle part : pas de colonne.
  assert.equal(ecrireCarnet([E[1]]).split('\n')[0], 'date;type;km;litres;prix;note');
});

test("adresse d'une facture sur le NAS", async () => {
  const { adresseFacture } = await import('../js/carnet.js');
  assert.equal(adresseFacture('https://nas.local:5006/Factures', '2026-05-07 Garage.pdf'), 'https://nas.local:5006/Factures/2026-05-07%20Garage.pdf');
  assert.equal(adresseFacture('https://nas.local:5006/Factures/', '2025/pneu #2.pdf'), 'https://nas.local:5006/Factures/2025/pneu%20%232.pdf');
  assert.throws(() => adresseFacture('pas une adresse', 'x.pdf'));
});

test('coût moyen par mois : depuis l\'achat, tout compris ou carburant + assurance', () => {
  const E = lireCarnet('date;type;km;litres;prix;note\n2025-06-01;revision;1000;;500;avant\n2026-01-10;plein;2000;;20;\n2026-02-10;freins;2100;;60;Plaquettes\n2026-02-20;frais;;;40;Carte grise\n');
  const moto = { achat: '2026-01-01', assurances: [{ depuis: '2026-01-01', montant: 365, par: 'an' }] };
  const c = coutMoyenMois(E, moto, '2026-03-02'); // 61 jours, ≈ 2 mois ; assurance : 1 € par jour
  assert.equal(c.debut, '2026-01-01');
  assert.ok(Math.abs(c.mois - 61 / (365.25 / 12)) < 1e-9);
  const m = c.mois;
  assert.equal(c.base, Math.round((20 + 61) / m * 100) / 100);
  assert.equal(c.tout, Math.round((20 + 61 + 60 + 40) / m * 100) / 100); // la révision d'avant l'achat ne compte pas
  assert.equal(c.entretiens, Math.round(60 / m * 100) / 100);
  // Moins d'un mois : on divise par un mois, pas par une fraction.
  assert.equal(coutMoyenMois(E, moto, '2026-01-15').carburant, 20);
});
