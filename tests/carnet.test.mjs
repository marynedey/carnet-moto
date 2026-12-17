import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireNombre, lireDate, lireCarnet, ecrireCarnet, appliquer, cle, etat, bilanCarburant, bilansPar, lireHistorique, dernierKm, REGLAGES_DEFAUT } from '../js/carnet.js';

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
  const r2 = lireHistorique('date;type;km\n2026-03-01;Graissage chaîne;8000\n2026-03-02;pneus;8100');
  assert.deepEqual(r2.entrees.map(e => e.type), ['graissage', 'pression']);
});
