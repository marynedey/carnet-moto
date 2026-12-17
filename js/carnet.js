// Logique du carnet, sans dépendance au navigateur (testée avec `node --test`).
// Le carnet est un fichier CSV (séparateur « ; », virgule décimale : il s'ouvre tel quel dans Excel) :
//   date;type;km;litres;prix;note
//   2026-12-16;plein;12450;12,5;24,30;
//   2026-12-10;graissage;12100;;;
// Colonnes en plus, seulement si elles servent : « garage » (oui = fait par un garage), « moto » (plusieurs motos :
// vide = la première moto de motos.json), « facture » (nom du fichier de la facture dans le dossier du NAS).
// Une colonne inconnue (venue d'une version plus récente) est gardée telle quelle à l'écriture.

// Catégories (filtres de l'historique, carnet pour un acheteur).
export const CATEGORIES = {
  carburant: 'Pleins', chaine: 'Chaîne', pneus: 'Pneus', freins: 'Freins', moteur: 'Moteur', suspension: 'Fourche et suspension',
  electricite: 'Électricité', revision: 'Révision', autre: 'Autre', frais: 'Frais',
};
export const TYPES = {
  graissage: { id: 'graissage', nom: 'Graissage', long: 'Chaîne graissée', titre: 'Graissage de la chaîne', categorie: 'chaine' },
  nettoyage: { id: 'nettoyage', nom: 'Nettoyage', long: 'Chaîne nettoyée + graissée', titre: 'Nettoyage + graissage de la chaîne', categorie: 'chaine' },
  pression: { id: 'pression', nom: 'Pression', long: 'Pression des pneus', titre: 'Pression des pneus', categorie: 'pneus' },
  plein: { id: 'plein', nom: 'Plein', long: "Plein d'essence", titre: "Plein d'essence", categorie: 'carburant' },
};
// Les autres entretiens (garage, réparations…) : le type est la catégorie, la note dit ce qui a été fait ; pas de rappel.
export const LIBRES = ['chaine', 'pneus', 'freins', 'moteur', 'suspension', 'electricite', 'revision', 'autre', 'frais'];
const EXEMPLES = {
  chaine: 'tension, kit chaîne…', pneus: 'pneu arrière changé…', freins: 'plaquettes, liquide de frein…', moteur: 'vidange, filtre à air, bougies…',
  suspension: 'joints spi, huile de fourche…', electricite: 'batterie, ampoule…', revision: 'révision des 24 000 km…', autre: '',
  frais: 'contrôle technique, carte grise, antivol…',
};
for (const id of LIBRES) TYPES[id] = { id, nom: CATEGORIES[id], long: CATEGORIES[id], titre: 'Autre entretien', categorie: id, libre: true, exemple: EXEMPLES[id] };
// « Frais » : une dépense qui n'est pas un entretien (comptée dans le coût de la moto, pas dans le carnet d'entretien).
Object.assign(TYPES.frais, { nom: 'Autres frais', long: 'Autres frais', titre: 'Frais', frais: true });
/** Un entretien (pas un plein, pas un frais). */
export const estEntretien = e => e.type !== 'plein' && Boolean(TYPES[e.type]) && !TYPES[e.type].frais;
/** Ce qu'on affiche d'une ligne : pour un autre entretien, ce qui a été fait. */
export const libelle = e => (TYPES[e.type].libre && e.note ? e.note : TYPES[e.type].long);
export const ENTRETIENS = ['graissage', 'nettoyage', 'pression'];
export const REGLAGES_DEFAUT = {
  graissage: { jours: 14, km: 500 },
  nettoyage: { jours: 30, km: 1000 },
  pression: { jours: 14, km: null },
};
export const ENTETE = 'date;type;km;litres;prix;note';

/* ---------- nombres et dates ---------- */

/** « 12,5 » → 12.5 ; « 12 450 » → 12450 ; « 1.234,50 » → 1234.5 ; vide → null. */
export function lireNombre(texte) {
  if (texte == null) return null;
  let s = String(texte).replace(/[\s\u00A0\u202F€]/g, '').replace(/(km|l|litres?|eur(os?)?)$/i, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // « 12.450 » km
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const ecrireNombre = n => (n == null || !Number.isFinite(n) ? '' : String(Math.round(n * 1000) / 1000).replace('.', ','));

/** « 2026-12-16 », « 16/12/2026 », « 16/12/26 », « 16.12.2026 » → « 2026-12-16 » (null si illisible). */
export function lireDate(texte) {
  const s = String(texte ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  return null;
}
function iso(a, m, j) {
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) return null;
  return d.toISOString().slice(0, 10);
}
export const jourNum = date => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86400000;
export const joursEntre = (de, a) => jourNum(a) - jourNum(de);
/** La date du jour (heure locale du téléphone). */
export const aujourdhui = (d = new Date()) => iso(d.getFullYear(), d.getMonth() + 1, d.getDate());

/* ---------- CSV ---------- */

function decouper(ligne, sep) {
  const champs = []; let cur = '', guillemets = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (guillemets) { if (c === '"' && ligne[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') guillemets = false; else cur += c; }
    else if (c === '"') guillemets = true;
    else if (c === sep) { champs.push(cur); cur = ''; }
    else cur += c;
  }
  champs.push(cur);
  return champs.map(c => c.trim());
}
const echapper = s => (/[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);

/** Lit le carnet (format de l'app). Les lignes illisibles sont ignorées. */
export function lireCarnet(texte) {
  const lignes = String(texte ?? '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (!lignes.length) return [];
  const tete = decouper(lignes[0], ';').map(c => c.toLowerCase());
  const col = nom => tete.indexOf(nom);
  const debut = col('date') >= 0 ? 1 : 0;
  const idx = debut ? { date: col('date'), type: col('type'), km: col('km'), litres: col('litres'), prix: col('prix'), note: col('note'), garage: col('garage'), moto: col('moto'), facture: col('facture') } : { date: 0, type: 1, km: 2, litres: 3, prix: 4, note: 5, garage: -1, moto: -1, facture: -1 };
  const connues = new Set(Object.values(idx)), autres = debut ? tete.map((nom, i) => [nom, i]).filter(([nom, i]) => nom && !connues.has(i)) : [];
  const out = [];
  for (const l of lignes.slice(debut)) {
    const c = decouper(l, ';'), date = lireDate(c[idx.date]), type = (c[idx.type] ?? '').toLowerCase();
    if (!date || !type) continue; // un type inconnu (venu d'une version plus récente) est gardé tel quel, sans être affiché
    const e = { date, type, km: lireNombre(c[idx.km]), litres: lireNombre(c[idx.litres]), prix: lireNombre(c[idx.prix]), note: idx.note >= 0 ? c[idx.note] ?? '' : '' };
    if (idx.moto >= 0 && c[idx.moto]) e.moto = c[idx.moto];
    if (idx.garage >= 0 && /^(oui|o|x|1|vrai|true|garage)$/i.test(c[idx.garage] ?? '')) e.garage = true;
    if (idx.facture >= 0 && c[idx.facture]?.trim()) e.facture = c[idx.facture].trim();
    for (const [nom, i] of autres) if (c[i]) (e.autres ??= {})[nom] = c[i];
    out.push(e);
  }
  return out;
}

/** Trie par date (l'ordre d'écriture est gardé pour un même jour) et écrit le CSV. */
export function ecrireCarnet(entrees) {
  const triees = entrees.map((e, i) => [e, i]).sort((a, b) => a[0].date.localeCompare(b[0].date) || a[1] - b[1]).map(([e]) => e);
  // Les colonnes « garage », « moto » et « facture » n'apparaissent que si elles servent ; puis les colonnes inconnues gardées.
  const garage = triees.some(e => e.garage), motos = triees.some(e => e.moto), factures = triees.some(e => e.facture);
  const autres = [...new Set(triees.flatMap(e => Object.keys(e.autres ?? {})))];
  const entete = ENTETE + (garage ? ';garage' : '') + (motos ? ';moto' : '') + (factures ? ';facture' : '') + autres.map(a => ';' + echapper(a)).join('');
  return [entete, ...triees.map(e => [e.date, e.type, e.km == null ? '' : String(Math.round(e.km)), ecrireNombre(e.litres), ecrireNombre(e.prix), echapper(e.note ?? ''),
    ...(garage ? [e.garage ? 'oui' : ''] : []), ...(motos ? [echapper(e.moto ?? '')] : []), ...(factures ? [echapper(e.facture ?? '')] : []),
    ...autres.map(a => echapper(e.autres?.[a] ?? ''))].join(';'))].join('\n') + '\n';
}

/** Identité d'une ligne (pour la supprimer ou éviter un doublon). */
export const cle = e => [e.date, e.type, e.km ?? '', e.litres ?? '', e.prix ?? '', e.note ?? ''].join('|') + (e.moto ? '|' + e.moto : '') + (e.garage ? '|garage' : '') + (e.facture ? '|f:' + e.facture : '');

/** Applique des opérations en attente : { op: 'ajout', entree }, { op: 'suppr', cle }, { op: 'modif', cle, entree }, { op: 'import', entrees }. */
export function appliquer(entrees, ops) {
  let res = [...entrees];
  for (const o of ops) {
    if (o.op === 'ajout') res.push(o.entree);
    else if (o.op === 'suppr') { const i = res.findIndex(e => cle(e) === o.cle); if (i >= 0) res.splice(i, 1); }
    else if (o.op === 'modif') { const i = res.findIndex(e => cle(e) === o.cle); if (i >= 0) res[i] = res[i].autres && !o.entree.autres ? { ...o.entree, autres: res[i].autres } : o.entree; } // ligne supprimée ailleurs : rien ; les colonnes inconnues restent
    else if (o.op === 'import') { const deja = new Set(res.map(cle)); res.push(...o.entrees.filter(e => !deja.has(cle(e)))); }
  }
  return res;
}

/* ---------- motos (profils, fichier motos.json) ---------- */

// { id, nom, modele, annee, immat, vin } ; sans fichier, une seule moto : « Ma moto ».
export const MOTO_DEFAUT = { id: 'moto', nom: 'Ma moto' };
export function lireMotos(texte) {
  try { const l = JSON.parse(texte || '[]'); return Array.isArray(l) ? l.filter(m => m && m.id) : []; } catch { return []; }
}
export const listeMotos = stockees => (stockees.length ? stockees : [MOTO_DEFAUT]);
export const ecrireMotos = liste => JSON.stringify(liste, null, 2) + '\n';
/** Opérations sur les profils : { op: 'moto', moto } (ajout ou modification), { op: 'moto-suppr', id }. */
export function appliquerMotos(stockees, ops) {
  let res = [...listeMotos(stockees)];
  for (const o of ops) {
    if (o.op === 'moto') { const i = res.findIndex(m => m.id === o.moto.id); if (i >= 0) res[i] = { ...res[i], ...o.moto }; else res.push(o.moto); }
    else if (o.op === 'moto-suppr' && res.length > 1) res = res.filter(m => m.id !== o.id);
  }
  return res;
}
/** Les lignes d'une moto (une ligne sans moto est à la première), de types connus. */
export const deLaMoto = (entrees, id, motos) => entrees.filter(e => TYPES[e.type] && (e.moto || motos[0].id) === id);
/** Ce qu'on écrit dans la colonne « moto » : rien pour la première. */
export const motoPourEcrire = (id, motos) => (id === motos[0].id ? undefined : id);
/** Un identifiant court pour une nouvelle moto, tiré de son nom. */
export function nouvelId(nom, motos) {
  const base = String(nom).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'moto';
  let id = base, n = 2;
  while (motos.some(m => m.id === id)) id = `${base}-${n++}`;
  return id;
}

/* ---------- état des entretiens ---------- */

export const dernierKm = entrees => entrees.reduce((m, e) => (e.km != null && (m == null || e.km > m) ? e.km : m), null);
/** La dernière entrée d'un type (un nettoyage compte aussi comme graissage). */
export function derniere(entrees, type) {
  const ok = e => e.type === type || (type === 'graissage' && e.type === 'nettoyage');
  return ecrireCarnetOrdre(entrees).filter(ok).pop() ?? null;
}
const ecrireCarnetOrdre = entrees => entrees.map((e, i) => [e, i]).sort((a, b) => a[0].date.localeCompare(b[0].date) || a[1] - b[1]).map(([e]) => e);

/** Où en est un entretien : jours et km depuis, part de l'intervalle (0 à 1), à faire. */
export function etat(entrees, type, reglages = REGLAGES_DEFAUT, jour = aujourdhui()) {
  const d = derniere(entrees, type);
  if (type === 'plein') return etatPlein(entrees, jour);
  const r = reglages[type] ?? REGLAGES_DEFAUT[type];
  if (!d) return { type, derniere: null, jours: null, kmDepuis: null, part: 0, aFaire: true };
  const jours = Math.max(0, joursEntre(d.date, jour)), km = dernierKm(entrees);
  const kmDepuis = d.km != null && km != null ? km - d.km : null;
  const part = Math.min(1, Math.max(r.jours ? jours / r.jours : 0, r.km && kmDepuis != null ? kmDepuis / r.km : 0));
  const joursRestants = r.jours ? r.jours - jours : null, kmRestants = r.km && kmDepuis != null ? r.km - kmDepuis : null;
  return { type, derniere: d, jours, kmDepuis, joursRestants, kmRestants, part, aFaire: part >= 1 };
}

/** Ce qu'il reste avant le prochain entretien : « Dans 4 j ou 125 km », « En retard de 3 j », « À faire aujourd'hui ». */
export function echeance(st) {
  if (!st.derniere) return 'Jamais noté';
  const jr = st.joursRestants, kr = st.kmRestants, j = n => `${n} jour${n > 1 ? 's' : ''}`, k = n => `${n.toLocaleString('fr-FR')} km`;
  if (!st.aFaire) return 'Dans ' + [jr != null ? j(jr) : null, kr != null ? k(kr) : null].filter(Boolean).join(' ou ');
  const retard = [jr != null && jr < 0 ? j(-jr) : null, kr != null && kr < 0 ? k(-kr) : null].filter(Boolean);
  return retard.length ? 'En retard de ' + retard.join(' et ') : "À faire aujourd'hui";
}
/** Le plein : km depuis le dernier, rapportés à la distance habituelle entre deux pleins. */
function etatPlein(entrees, jour) {
  const pleins = ecrireCarnetOrdre(entrees).filter(e => e.type === 'plein'), d = pleins[pleins.length - 1] ?? null;
  if (!d) return { type: 'plein', derniere: null, jours: null, kmDepuis: null, part: 0, aFaire: false };
  const avecKm = pleins.filter(e => e.km != null).sort((a, b) => a.km - b.km);
  const ecarts = avecKm.slice(1).map((e, i) => e.km - avecKm[i].km).filter(x => x > 0);
  const habituel = ecarts.length ? ecarts.reduce((a, b) => a + b, 0) / ecarts.length : null, km = dernierKm(entrees);
  const kmDepuis = d.km != null && km != null ? km - d.km : null;
  return { type: 'plein', derniere: d, jours: Math.max(0, joursEntre(d.date, jour)), kmDepuis, habituel, kmRestants: habituel && kmDepuis != null ? Math.round(habituel - kmDepuis) : null, part: habituel && kmDepuis != null ? Math.min(1, kmDepuis / habituel) : 0, aFaire: false };
}

/* ---------- carburant ---------- */

/**
 * Bilan des pleins dont la date passe le filtre. La consommation se calcule de plein à plein
 * (on suppose le réservoir rempli à chaque fois) : les litres d'un plein / les km depuis le plein d'avant.
 */
export function bilanCarburant(entrees, filtre = () => true) {
  const pleins = ecrireCarnetOrdre(entrees).filter(e => e.type === 'plein');
  const dedans = pleins.filter(e => filtre(e.date));
  const avecKm = pleins.filter(e => e.km != null).sort((a, b) => a.km - b.km || a.date.localeCompare(b.date));
  // Plein sans litres mais avec le prix : litres estimés au prix moyen du litre de tout le carnet.
  const complets = pleins.filter(e => e.litres && e.prix != null);
  const prixRef = complets.length ? complets.reduce((s, e) => s + e.prix, 0) / complets.reduce((s, e) => s + e.litres, 0) : null;
  const litresDe = e => e.litres ?? (e.prix != null && prixRef ? e.prix / prixRef : null);
  // dist : tous les km faits (depuis le plein d'avant) ; distL et distP : ceux des pleins dont on a (ou estime) les litres, le prix.
  let dist = 0, distL = 0, litresConso = 0, distP = 0, prixConso = 0;
  avecKm.forEach((e, i) => {
    if (i === 0 || !filtre(e.date) || !(e.km > avecKm[i - 1].km)) return;
    const d = e.km - avecKm[i - 1].km, l = litresDe(e);
    dist += d;
    if (l != null) { distL += d; litresConso += l; }
    if (e.prix != null) { distP += d; prixConso += e.prix; }
  });
  const litres = dedans.reduce((s, e) => s + (litresDe(e) ?? 0), 0), prix = dedans.reduce((s, e) => s + (e.prix ?? 0), 0);
  const avecLesDeux = dedans.filter(e => e.litres && e.prix != null);
  const prixLitre = avecLesDeux.length ? avecLesDeux.reduce((s, e) => s + e.prix, 0) / avecLesDeux.reduce((s, e) => s + e.litres, 0) : null;
  return {
    pleins: dedans.length, litres, prix, km: dist,
    litresNotes: dedans.reduce((s, e) => s + (e.litres ?? 0), 0), pleinsAvecLitres: dedans.filter(e => e.litres != null).length,
    estime: dedans.some(e => e.litres == null && litresDe(e) != null), // des litres viennent du prix
    conso: distL > 0 ? litresConso / distL * 100 : null, // L/100 km
    cout100: distP > 0 ? prixConso / distP * 100 : null,  // € pour 100 km
    prixLitre, // seulement les pleins où litres et prix sont notés
  };
}

/** Bilans par mois (« 2026-12 ») ou par année (« 2026 »), du plus récent au plus ancien. */
export function bilansPar(entrees, periode = 'mois') {
  const long = periode === 'mois' ? 7 : 4;
  const cles = [...new Set(entrees.filter(e => e.type === 'plein').map(e => e.date.slice(0, long)))].sort().reverse();
  return cles.map(c => ({ periode: c, ...bilanCarburant(entrees, d => d.startsWith(c)) }));
}

/* ---------- import d'un historique ---------- */

const NOMS = {
  date: /^(date|jour)/, km: /^(km|kilom|compteur|odom)/, litres: /^(litre|l$|quantit|volume)/,
  prix: /^(prix|montant|co[uû]t|total|€|eur|somme)/, type: /^(type|op[ée]ration|nature)/, note: /^(note|remarque|comment|station|lieu)/,
};
/**
 * Lit un historique collé ou un fichier CSV d'une autre source (Excel, Google Sheets, une autre app) :
 * séparateur « ; », « , » ou tabulation, colonnes reconnues par leur nom. Sans colonne « type », ce sont des pleins.
 */
export function lireHistorique(texte) {
  const lignes = String(texte ?? '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (!lignes.length) return { entrees: [], ignorees: 0, colonnes: [] };
  const sep = ['\t', ';', ','].map(s => [s, decouper(lignes[0], s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const tete = decouper(lignes[0], sep).map(c => c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[()]/g, '').trim());
  const idx = {};
  for (const [nom, re] of Object.entries(NOMS)) { const i = tete.findIndex((t, k) => re.test(t) && !Object.values(idx).includes(k)); if (i >= 0) idx[nom] = i; }
  const avecTete = idx.date != null;
  if (!avecTete) Object.assign(idx, { date: 0, km: 1, litres: 2, prix: 3 });
  const entrees = []; let ignorees = 0;
  for (const l of lignes.slice(avecTete ? 1 : 0)) {
    const c = decouper(l, sep), date = lireDate(c[idx.date]);
    const brut = idx.type != null ? (c[idx.type] ?? '').toLowerCase() : 'plein';
    const type = TYPES[brut] ? brut : /grais/.test(brut) ? 'graissage' : /nettoy/.test(brut) ? 'nettoyage' : /pression/.test(brut) ? 'pression' : /pneu/.test(brut) ? 'pneus' : /frein|plaquette/.test(brut) ? 'freins' : /vidange|moteur|filtre|bougie/.test(brut) ? 'moteur' : /fourche|amortiss|suspension/.test(brut) ? 'suspension' : /batterie|[ée]lectri/.test(brut) ? 'electricite' : /r[ée]vision/.test(brut) ? 'revision' : /cha[iî]ne/.test(brut) ? 'chaine' : /autre|garage|r[ée]paration/.test(brut) ? 'autre' : /plein|essence|carbu/.test(brut) || !brut ? 'plein' : null;
    const e = { date, type, km: lireNombre(c[idx.km]), litres: idx.litres != null ? lireNombre(c[idx.litres]) : null, prix: idx.prix != null ? lireNombre(c[idx.prix]) : null, note: idx.note != null ? c[idx.note] ?? '' : '' };
    if (!date || !type || (e.km == null && e.litres == null && e.prix == null && type === 'plein')) { ignorees++; continue; }
    if (e.km != null) e.km = Math.round(e.km);
    entrees.push(e);
  }
  return { entrees, ignorees, colonnes: Object.keys(idx).filter(k => idx[k] != null) };
}

/* ---------- tableau de bord ---------- */

/** Les relevés du compteur : un par jour (le plus haut), dans l'ordre, sans retour en arrière. */
export function relevesKm(entrees) {
  const parJour = new Map();
  for (const e of entrees) if (e.km != null && e.km > (parJour.get(e.date) ?? -1)) parJour.set(e.date, e.km);
  const out = [];
  for (const [date, km] of [...parJour].sort((a, b) => a[0].localeCompare(b[0]))) if (!out.length || km >= out[out.length - 1].km) out.push({ date, km });
  return out;
}

/** Km par jour en moyenne sur les `fenetre` derniers jours de relevés (tout l'historique s'il y en a trop peu). */
export function kmParJour(releves, fenetre = 90) {
  if (releves.length < 2) return null;
  const fin = releves[releves.length - 1];
  let debut = releves.find(r => joursEntre(r.date, fin.date) <= fenetre);
  if (debut === fin) debut = releves[releves.length - 2];
  const j = joursEntre(debut.date, fin.date);
  return j > 0 ? (fin.km - debut.km) / j : null;
}

/* ---------- date d'achat : ce qui est avant appartient aux propriétaires précédents ---------- */

/** Vrai si la ligne date d'avant l'achat de la moto (`moto.achat`, AAAA-MM-JJ) : faite par un propriétaire précédent. */
export const avantAchat = (e, moto) => Boolean(moto?.achat && e.date < moto.achat);
/** Les lignes à moi (depuis l'achat ; toutes si la date d'achat n'est pas connue). */
export const aMoi = (entrees, moto) => entrees.filter(e => !avantAchat(e, moto));

/**
 * Km parcourus dans une période (relevés du compteur), depuis l'achat seulement : le point de départ est le dernier
 * relevé avant la période s'il est à moi, sinon le premier relevé de la période.
 */
export function kmPeriode(entrees, periode, moto) {
  const R = relevesKm(entrees).filter(r => !avantAchat(r, moto)), dans = R.filter(r => r.date.startsWith(periode));
  const avant = R.filter(r => r.date < periode).pop() ?? dans[0];
  return dans.length && avant ? dans[dans.length - 1].km - avant.km : 0;
}

/** Chiffres d'une année (à moi) : km parcourus, entretiens, passages au garage (jours), dépensé en carburant. */
export function chiffresAnnee(entrees, annee, moto) {
  const lignes = aMoi(entrees, moto).filter(e => e.date.startsWith(annee) && TYPES[e.type]);
  return {
    km: kmPeriode(entrees, annee, moto),
    entretiens: lignes.filter(estEntretien).length,
    garage: new Set(lignes.filter(e => e.garage).map(e => e.date)).size,
    carburant: lignes.filter(e => e.type === 'plein').reduce((s, e) => s + (e.prix ?? 0), 0),
  };
}

/** État d'un rappel pour son étiquette : « retard » (à faire), « bientot » (75 % de l'intervalle), « ok ». */
export const statut = st => (!st.derniere || st.aFaire ? 'retard' : st.part >= 0.75 ? 'bientot' : 'ok');

/* ---------- ce que coûte la moto ---------- */

/** Premier et dernier jour d'une période « 2026 » ou « 2026-05 ». */
export function bornes(periode) {
  if (periode.length === 4) return [`${periode}-01-01`, `${periode}-12-31`];
  const [a, m] = periode.split('-').map(Number), fin = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return [`${periode}-01`, `${periode}-${String(fin).padStart(2, '0')}`];
}

/**
 * L'assurance entre deux dates (incluses), répartie jour par jour. Tarifs : [{ depuis, montant, par: 'mois' | 'an' }] ;
 * un tarif vaut jusqu'au suivant.
 */
export function coutAssurance(tarifs = [], debut, fin) {
  const T = tarifs.filter(t => t.depuis && t.montant > 0).sort((a, b) => a.depuis.localeCompare(b.depuis));
  let total = 0;
  T.forEach((t, i) => {
    const de = Math.max(jourNum(t.depuis), jourNum(debut)), a = Math.min(i + 1 < T.length ? jourNum(T[i + 1].depuis) - 1 : Infinity, jourNum(fin));
    if (a >= de) total += (a - de + 1) * (t.par === 'mois' ? t.montant * 12 : t.montant) / 365;
  });
  return Math.round(total * 100) / 100;
}

/**
 * Ce qu'a coûté la moto dans une période (jusqu'à `jour` pour l'assurance) : par poste, total, et par km.
 * Seulement depuis l'achat : ce qu'ont payé les propriétaires précédents ne compte pas.
 */
export function couts(entrees, moto, periode, jour = aujourdhui()) {
  const [debutP, finP] = bornes(periode), fin = finP < jour ? finP : jour;
  const debut = moto?.achat && moto.achat > debutP ? moto.achat : debutP;
  const L = aMoi(entrees, moto).filter(e => e.date.startsWith(periode) && TYPES[e.type] && e.prix != null);
  const somme = f => Math.round(L.filter(f).reduce((s, e) => s + e.prix, 0) * 100) / 100;
  const c = {
    carburant: somme(e => e.type === 'plein'),
    entretiens: somme(estEntretien),
    assurance: debut <= fin ? coutAssurance(moto?.assurances, debut, fin) : 0,
    frais: somme(e => TYPES[e.type].frais),
  };
  const total = Math.round((c.carburant + c.entretiens + c.assurance + c.frais) * 100) / 100, km = kmPeriode(entrees, periode, moto);
  return { ...c, total, km, parKm: km > 0 ? total / km : null };
}

/**
 * Ce que coûte la moto par mois en moyenne, depuis l'achat (sinon depuis la première ligne) jusqu'à `jour` :
 * chaque poste divisé par le nombre de mois écoulés (au moins un). `tout` = tous les postes, `base` = carburant + assurance.
 */
export function coutMoyenMois(entrees, moto, jour = aujourdhui()) {
  const L = aMoi(entrees, moto).filter(e => TYPES[e.type] && e.date <= jour);
  const debut = moto?.achat || L.map(e => e.date).sort()[0];
  if (!debut || debut > jour) return null;
  const mois = Math.max(1, (jourNum(jour) - jourNum(debut) + 1) / (365.25 / 12));
  const somme = f => L.filter(e => e.prix != null && f(e)).reduce((s, e) => s + e.prix, 0);
  const total = {
    carburant: somme(e => e.type === 'plein'),
    entretiens: somme(estEntretien),
    assurance: coutAssurance(moto?.assurances, debut, jour),
    frais: somme(e => TYPES[e.type].frais),
  };
  const arrondi = n => Math.round(n * 100) / 100;
  const par = Object.fromEntries(Object.entries(total).map(([k, v]) => [k, arrondi(v / mois)]));
  return { debut, mois, ...par, tout: arrondi((total.carburant + total.entretiens + total.assurance + total.frais) / mois), base: arrondi((total.carburant + total.assurance) / mois) };
}

/** Les périodes (mois ou années) du carnet depuis l'achat, de la plus récente à la plus ancienne, jusqu'à `jour`. */
export function periodes(entrees, moto, par = 'mois', jour = aujourdhui()) {
  const dates = [...aMoi(entrees, moto).filter(e => TYPES[e.type]).map(e => e.date), ...(moto?.assurances ?? []).map(t => t.depuis).filter(Boolean), moto?.achat].filter(Boolean).filter(d => !moto?.achat || d >= moto.achat).sort();
  if (!dates.length) return [];
  const out = [];
  if (par === 'annee') for (let a = +dates[0].slice(0, 4); a <= +jour.slice(0, 4); a++) out.push(String(a));
  else for (let [a, m] = dates[0].slice(0, 7).split('-').map(Number); `${a}-${String(m).padStart(2, '0')}` <= jour.slice(0, 7); m === 12 ? (a++, m = 1) : m++) out.push(`${a}-${String(m).padStart(2, '0')}`);
  return out.reverse();
}

/** Adresse d'une facture : le dossier réglé (NAS) + le nom du fichier (chaque partie du chemin encodée). */
export function adresseFacture(dossier, nom) {
  const base = dossier.endsWith('/') ? dossier : dossier + '/';
  return new URL(nom.split('/').map(encodeURIComponent).join('/'), base).href;
}
