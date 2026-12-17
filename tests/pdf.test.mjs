import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerPdf, codes, couper, lirePolice, lireJpeg } from '../js/pdf.js';

const F = n => readFileSync(new URL(`../fonts/${n}.ttf`, import.meta.url));
const polices = { titre: F('barlowcondensed-semibold'), texte: F('barlow-regular'), italique: F('barlow-italic'), gras: F('barlow-semibold') };

test('texte en Windows-1252 : accents, €, œ, espaces fines des nombres', () => {
  assert.deepEqual(codes('é€œ'), [0xE9, 0x80, 0x9C]);
  assert.deepEqual(codes((23400).toLocaleString('fr-FR')), [0x32, 0x33, 0xA0, 0x34, 0x30, 0x30]);
  assert.deepEqual(codes('≈→'), [0x7E, 0x3F]);
});

test('police : nom, largeurs, découpage en lignes', () => {
  const p = lirePolice(polices.texte);
  assert.equal(p.nom, 'Barlow-Regular');
  assert.equal(p.largeurs.length, 224);
  assert.ok(p.largeurs[0x57 - 32] > p.largeurs[0x69 - 32]); // W plus large que i
  const lignes = couper(p, 'Pneu arrière changé (clou planté, en fin de vie), montage et équilibrage', 10, 120);
  assert.ok(lignes.length > 1);
  assert.equal(lignes.join(' '), 'Pneu arrière changé (clou planté, en fin de vie), montage et équilibrage');
});

test('JPEG : taille lue dans le fichier', () => {
  const img = lireJpeg(readFileSync(new URL('../icons/moto-defaut.jpg', import.meta.url)));
  assert.ok(img.l > 0 && img.h > 0 && img.composantes === 3);
});

test('PDF : fichier valide (table des objets juste), plusieurs pages, polices intégrées', async () => {
  const lignes = Array.from({ length: 40 }, (_, i) => ({ date: '07/05/2026', km: i % 2 ? '23 400' : '', titre: 'Pneus', detail: 'Pneu arrière changé (clou planté), montage et équilibrage', garage: i % 3 === 0, prix: '80,00 €', ancien: i > 30 }));
  const octets = await creerPdf({
    titre: "Carnet d'entretien", ident: 'Honda CB125F de 2020', rappel: 'Honda CB125F, AA-123-AA',
    champs: [['Immatriculation', 'AA-123-AA'], ['Kilométrage', '23 525 km']], km: 23525, kmDate: 'relevé le 13 décembre 2026',
    photo: readFileSync(new URL('../icons/moto-defaut.jpg', import.meta.url)),
    dernieres: [{ titre: 'Pneus', detail: '7 mai 2026' }],
    entretiens: { prix: true, jalon: 'Avant le 2 avril 2026 : propriétaires précédents', lignes },
    carburant: { prix: true, resume: '3 pleins.', lignes: [{ date: '13/12/2026', km: '23 525', litres: '9,01', prix: '16,89 €' }] },
    pied: 'Édité le 17 décembre 2026.',
  }, polices);
  const t = Buffer.from(octets).toString('latin1');
  assert.ok(t.startsWith('%PDF-1.7\n'));
  assert.ok(t.endsWith('%%EOF\n'));
  // Chaque entrée de la table pointe sur le bon objet.
  const debutXref = +t.match(/startxref\n(\d+)/)[1];
  assert.ok(t.slice(debutXref).startsWith('xref\n'));
  const entrees = [...t.slice(debutXref).matchAll(/^(\d{10}) 00000 n $/gm)].map(m => +m[1]);
  entrees.forEach((pos, i) => assert.ok(t.startsWith(`${i + 1} 0 obj\n`, pos), `objet ${i + 1}`));
  assert.ok(+t.match(/\/Count (\d+)/)[1] >= 2);
  assert.equal((t.match(/\/FontFile2 /g) || []).length, 4);
  assert.match(t, /\/Subtype \/Image .*\/Filter \/DCTDecode/);
  assert.doesNotMatch(t, /https?:\/\//); // aucune adresse dans le document
});
