/**
 * Le carnet pour un acheteur en vrai PDF (A4), fabriqué ici sans bibliothèque : polices Barlow intégrées
 * (sous-ensembles Windows-1252 dans fonts/*.ttf), photo de la moto en JPEG, pages numérotées, rien du navigateur
 * autour (ni adresse, ni date d'impression). Sans dépendance au navigateur : testé avec `node --test`.
 *
 * creerPdf(doc, polices) → Uint8Array. `polices` : { titre, texte, italique, gras } = octets des .ttf.
 * `doc` (préparé par app.js, voir modeleFiche) : { titre, ident, champs: [[nom, valeur]], km, kmDate, photo (octets JPEG),
 * dernieres: [{ titre, quoi, detail }], entretiens: { prix, lignes: [{ date, km, titre, detail, garage, prix, ancien }], jalon },
 * carburant: { resume, prix, lignes: [{ date, km, litres, prix }] } | null, pied, rappel }.
 */

/* ---------- texte : Windows-1252 (l'encodage des polices simples d'un PDF) ---------- */

const CP1252 = { 0x80: 0x20AC, 0x82: 0x201A, 0x83: 0x0192, 0x84: 0x201E, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021, 0x88: 0x02C6, 0x89: 0x2030, 0x8A: 0x0160, 0x8B: 0x2039, 0x8C: 0x0152, 0x8E: 0x017D, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201C, 0x94: 0x201D, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x02DC, 0x99: 0x2122, 0x9A: 0x0161, 0x9B: 0x203A, 0x9C: 0x0153, 0x9E: 0x017E, 0x9F: 0x0178 };
const VERS_CODE = new Map(Object.entries(CP1252).map(([c, u]) => [u, +c]));
for (const u of [0x202F, 0x2009, 0x2007]) VERS_CODE.set(u, 0xA0); // espaces fines (nombres et prix en français)
for (const u of [0x2010, 0x2011, 0x2212]) VERS_CODE.set(u, 0x2D);
VERS_CODE.set(0x2248, 0x7E); // ≈

/** Une chaîne → ses codes Windows-1252 (un caractère absent devient « ? »). */
export function codes(s) {
  const r = [];
  for (const ch of String(s)) {
    const u = ch.codePointAt(0);
    r.push(u < 0x80 || (u >= 0xA0 && u <= 0xFF) ? u : VERS_CODE.get(u) ?? 0x3F);
  }
  return r;
}
const UNICODE = c => (c >= 0x80 && c <= 0x9F ? CP1252[c] ?? 0 : c);

/* ---------- polices TrueType : ce qu'il faut pour les déclarer et mesurer le texte ---------- */

/** Lit une police : largeurs des codes 32 à 255 (en millièmes de corps), cadre, hauteurs. */
export function lirePolice(octets) {
  const o = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
  const v = new DataView(o.buffer, o.byteOffset, o.byteLength), t = {};
  for (let i = 0, n = v.getUint16(4); i < n; i++) t[String.fromCharCode(...o.subarray(12 + i * 16, 16 + i * 16))] = v.getUint32(20 + i * 16);
  const em = v.getUint16(t.head + 18), k = 1000 / em, u = x => Math.round(x * k);
  const nbMetriques = v.getUint16(t.hhea + 34), avance = g => v.getUint16(t.hmtx + 4 * Math.min(g, nbMetriques - 1));
  // cmap : la table Unicode (3, 1) au format 4
  let glyphe = () => 0;
  for (let i = 0, n = v.getUint16(t.cmap + 2); i < n; i++) {
    const p = v.getUint16(t.cmap + 4 + i * 8), e = v.getUint16(t.cmap + 6 + i * 8), s = t.cmap + v.getUint32(t.cmap + 8 + i * 8);
    if (p !== 3 || e !== 1 || v.getUint16(s) !== 4) continue;
    const seg = v.getUint16(s + 6) / 2, fin = s + 14, debut = fin + seg * 2 + 2, delta = debut + seg * 2, decal = delta + seg * 2;
    glyphe = c => {
      for (let j = 0; j < seg; j++) {
        if (c > v.getUint16(fin + j * 2)) continue;
        if (c < v.getUint16(debut + j * 2)) return 0;
        const ro = v.getUint16(decal + j * 2);
        if (!ro) return (c + v.getInt16(delta + j * 2)) & 0xFFFF;
        const g = v.getUint16(decal + j * 2 + ro + (c - v.getUint16(debut + j * 2)) * 2);
        return g ? (g + v.getInt16(delta + j * 2)) & 0xFFFF : 0;
      }
      return 0;
    };
  }
  const largeurs = [];
  for (let c = 32; c <= 255; c++) largeurs.push(u(avance(glyphe(UNICODE(c)))));
  const os2 = t['OS/2'];
  return {
    octets: o, largeurs,
    nom: String.fromCharCode(...[...nomPostScript(o, v, t.name)].map(c => c.charCodeAt(0))),
    cadre: [36, 38, 40, 42].map(d => u(v.getInt16(t.head + d))),
    montee: u(v.getInt16(t.hhea + 4)), descente: u(v.getInt16(t.hhea + 6)),
    capitales: os2 && v.getUint16(os2) >= 2 ? u(v.getInt16(os2 + 88)) : 700,
    italique: t.post ? v.getInt32(t.post + 4) / 65536 : 0,
  };
}
function nomPostScript(o, v, name) {
  for (let i = 0, n = v.getUint16(name + 2), chaines = name + v.getUint16(name + 4); i < n; i++) {
    const r = name + 6 + i * 12;
    if (v.getUint16(r + 6) !== 6) continue;
    const debut = chaines + v.getUint16(r + 10), long = v.getUint16(r + 8), plateforme = v.getUint16(r);
    let s = '';
    if (plateforme === 3 || plateforme === 0) for (let j = 0; j < long; j += 2) s += String.fromCharCode(v.getUint16(debut + j));
    else s = String.fromCharCode(...o.subarray(debut, debut + long));
    return s.replace(/[^A-Za-z0-9-]/g, '');
  }
  return 'Police';
}
const largeur = (p, s, corps) => codes(s).reduce((a, c) => a + (p.largeurs[c - 32] ?? 500), 0) * corps / 1000;

/** Coupe un texte en lignes d'au plus `max` points de large (un mot trop long est coupé). */
export function couper(p, s, corps, max) {
  const lignes = [];
  for (const para of String(s).split('\n')) {
    let l = '';
    for (const mot of para.split(/ +/)) {
      const essai = l ? `${l} ${mot}` : mot;
      if (largeur(p, essai, corps) <= max) { l = essai; continue; }
      if (l) lignes.push(l);
      l = mot;
      while (largeur(p, l, corps) > max && l.length > 1) {
        let i = l.length - 1;
        while (i > 1 && largeur(p, l.slice(0, i), corps) > max) i--;
        lignes.push(l.slice(0, i)); l = l.slice(i);
      }
    }
    lignes.push(l);
  }
  return lignes;
}

/* ---------- JPEG : taille et couleurs, pour l'intégrer tel quel ---------- */

export function lireJpeg(o) {
  if (!o || o[0] !== 0xFF || o[1] !== 0xD8) return null;
  for (let i = 2; i + 9 < o.length;) {
    if (o[i] !== 0xFF) { i++; continue; }
    const m = o[i + 1], long = (o[i + 2] << 8) | o[i + 3];
    if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return { h: (o[i + 5] << 8) | o[i + 6], l: (o[i + 7] << 8) | o[i + 8], composantes: o[i + 9] };
    i += 2 + long;
  }
  return null;
}

/* ---------- le fichier PDF ---------- */

const ascii = s => new TextEncoder().encode(s);
const chaine = s => '(' + codes(s).map(c => (c === 0x28 || c === 0x29 || c === 0x5C ? '\\' + String.fromCharCode(c) : c < 32 || c > 126 ? '\\' + c.toString(8).padStart(3, '0') : String.fromCharCode(c))).join('') + ')';
const texteInfo = s => '<FEFF' + [...String(s)].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('').toUpperCase() + '>';
const f = n => (Math.round(n * 100) / 100).toString();
const rvb = hex => [1, 3, 5].map(i => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');

async function compresser(octets) {
  const flux = new Blob([octets]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(flux).arrayBuffer());
}

const A4 = [595.28, 841.89];
const COULEURS = { encre: '#16191D', doux: '#5B636E', trait: '#D5D9DF', bande: '#F0F1F4', tampon: '#5B3FA8', blanc: '#FFFFFF' };

/** Un rectangle (coins arrondis si r), en coordonnées du PDF (Y = bas du rectangle). */
function cheminBas(x, Y, l, h, r) {
  const k = 0.5523 * r;
  if (!r) return `${f(x)} ${f(Y)} ${f(l)} ${f(h)} re`;
  return [`${f(x + r)} ${f(Y)} m`, `${f(x + l - r)} ${f(Y)} l`, `${f(x + l - r + k)} ${f(Y)} ${f(x + l)} ${f(Y + r - k)} ${f(x + l)} ${f(Y + r)} c`,
    `${f(x + l)} ${f(Y + h - r)} l`, `${f(x + l)} ${f(Y + h - r + k)} ${f(x + l - r + k)} ${f(Y + h)} ${f(x + l - r)} ${f(Y + h)} c`,
    `${f(x + r)} ${f(Y + h)} l`, `${f(x + r - k)} ${f(Y + h)} ${f(x)} ${f(Y + h - r + k)} ${f(x)} ${f(Y + h - r)} c`,
    `${f(x)} ${f(Y + r)} l`, `${f(x)} ${f(Y + r - k)} ${f(x + r - k)} ${f(Y)} ${f(x + r)} ${f(Y)} c`, 'h'].join(' ');
}

/** Une page : des ordres de dessin, en points, origine en haut à gauche (le PDF compte depuis le bas). */
class Page {
  constructor() { this.ops = []; }
  o(s) { this.ops.push(s); }
  texte(x, y, s, police, corps, couleur = 'encre', aligner = 'gauche') {
    const l = largeur(police, s, corps);
    const x0 = aligner === 'droite' ? x - l : aligner === 'centre' ? x - l / 2 : x;
    this.o(`BT /${police.cle} ${f(corps)} Tf ${rvb(COULEURS[couleur])} rg ${f(x0)} ${f(A4[1] - y)} Td ${chaine(s)} Tj ET`);
    return l;
  }
  chemin(x, y, l, h, r) { return cheminBas(x, A4[1] - y - h, l, h, r); }
  rect(x, y, l, h, couleur, r = 0) { this.o(`${rvb(COULEURS[couleur])} rg ${this.chemin(x, y, l, h, r)} f`); }
  trait(x1, y1, x2, y2, couleur = 'trait', epaisseur = 0.5) { this.o(`${rvb(COULEURS[couleur])} RG ${f(epaisseur)} w ${f(x1)} ${f(A4[1] - y1)} m ${f(x2)} ${f(A4[1] - y2)} l S`); }
  /** La photo, recadrée pour remplir le cadre (comme object-fit: cover), coins arrondis. */
  image(nom, img, x, y, l, h, r) {
    const e = Math.max(l / img.l, h / img.h), il = img.l * e, ih = img.h * e;
    this.o(`q ${this.chemin(x, y, l, h, r)} W n ${f(il)} 0 0 ${f(ih)} ${f(x - (il - l) / 2)} ${f(A4[1] - y - h - (ih - h) / 2)} cm /${nom} Do Q`);
  }
  /** L'estampille « Garage » : un tampon violet, un peu penché, l'encre pas tout à fait opaque. */
  tampon(cx, cy, police, angle) {
    const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), l = 44, h = 15;
    this.o(`q /Encre gs ${f(c)} ${f(s)} ${f(-s)} ${f(c)} ${f(cx)} ${f(A4[1] - cy)} cm`
      + ` ${rvb(COULEURS.tampon)} RG 1.1 w ${cheminBas(-l / 2, -h / 2, l, h, 3)} S`
      + ` BT /${police.cle} 9 Tf ${rvb(COULEURS.tampon)} rg ${f(-largeur(police, 'Garage', 9) / 2)} -3.1 Td ${chaine('Garage')} Tj ET Q`);
  }
}

export async function creerPdf(doc, polices) {
  const P = {};
  for (const [cle, octets] of Object.entries(polices)) P[cle] = { ...lirePolice(octets), cle };
  const [L, H] = A4, M = 50, HAUT = 54, BAS = H - 62, plein = L - 2 * M;
  const pages = [];
  let p, y;
  const nouvellePage = () => { p = new Page(); pages.push(p); y = HAUT; };
  const place = (h, suite) => { if (y + h > BAS) { nouvellePage(); suite?.(); return true; } return false; };
  nouvellePage();

  /* En-tête : titre, modèle, photo, identité, compteur */
  const img = doc.photo ? lireJpeg(doc.photo) : null;
  const largPhoto = img ? 186 : 0, hautPhoto = img ? 140 : 0, colonne = plein - (img ? largPhoto + 20 : 0);
  if (img) p.image('Photo', img, L - M - largPhoto, y, largPhoto, hautPhoto, 6);
  p.texte(M, y + 28, doc.titre, P.titre, 32);
  y += 28;
  for (const l of couper(P.gras, doc.ident, 13, colonne)) { y += 19; p.texte(M, y, l, P.gras, 13, 'doux'); }
  y += 22;
  const etiquette = 108;
  for (const [nom, valeur] of doc.champs) {
    if (nom === 'Kilométrage' && doc.km != null) {
      // Le compteur, comme sur la carte de la moto : un chiffre par rouleau.
      const haut = y + 9;
      p.texte(M, haut + 15, nom, P.texte, 9.5, 'doux');
      let x = M + etiquette;
      for (const ch of String(Math.round(doc.km))) { p.rect(x, haut, 15, 21, 'encre', 2.5); p.texte(x + 7.5, haut + 15.5, ch, P.titre, 15, 'blanc', 'centre'); x += 17; }
      p.texte(x + 4, haut + 15.5, 'km', P.titre, 14);
      y = haut + 21;
      if (doc.kmDate) { y += 12; p.texte(M + etiquette, y, doc.kmDate, P.texte, 8.5, 'doux'); }
      y += 4;
      continue;
    }
    const lignes = couper(P.gras, valeur, 10.5, colonne - etiquette);
    y += 16;
    p.texte(M, y, nom, P.texte, 9.5, 'doux');
    lignes.forEach((l, i) => p.texte(M + etiquette, y + i * 14, l, P.gras, 10.5));
    y += (lignes.length - 1) * 14;
  }
  y = Math.max(y, HAUT + hautPhoto) + 26;

  const titreSection = t => {
    place(60);
    p.texte(M, y + 16, t, P.titre, 17);
    p.trait(M, y + 23, L - M, y + 23, 'encre', 0.8);
    y += 23;
  };

  /* Derniers entretiens : deux colonnes */
  if (doc.dernieres?.length) {
    titreSection('Derniers entretiens');
    y += 6;
    const col = (plein - 20) / 2;
    for (let i = 0; i < doc.dernieres.length; i += 2) {
      const paire = doc.dernieres.slice(i, i + 2).map(d => [couper(P.gras, d.titre, 10, col), couper(P.texte, d.quoi ? `${d.quoi}\n${d.detail}` : d.detail, 9, col)]);
      const h = Math.max(...paire.map(([a, b]) => a.length * 13 + b.length * 12)) + 9;
      place(h);
      paire.forEach(([a, b], j) => {
        const x = M + j * (col + 20);
        let yy = y + 12;
        for (const l of a) { p.texte(x, yy, l, P.gras, 10); yy += 13; }
        for (const l of b) { p.texte(x, yy - 1, l, P.texte, 9, 'doux'); yy += 12; }
      });
      y += h;
    }
    y += 16;
  }

  /* Un tableau : colonnes { titre, larg, droite }, lignes = cellules déjà prêtes */
  const tableau = (titre, colonnes, lignes) => {
    titreSection(titre);
    const flex = plein - colonnes.reduce((a, c) => a + (c.larg ?? 0), 0);
    const xs = []; let x = M;
    for (const c of colonnes) { xs.push(x); x += c.larg ?? flex; }
    const entete = () => {
      colonnes.forEach((c, i) => c.titre && p.texte(c.droite ? xs[i] + (c.larg ?? flex) - (i === colonnes.length - 1 ? 0 : 14) : xs[i], y + 14, c.titre, P.texte, 8.5, 'doux', c.droite ? 'droite' : 'gauche'));
      y += 20;
      p.trait(M, y, L - M, y, 'trait', 0.5);
    };
    entete();
    lignes.forEach((ligne, n) => {
      if (ligne.jalon) {
        place(30, () => { p.texte(M, y + 12, `${titre} (suite)`, P.texte, 8.5, 'doux'); y += 16; entete(); });
        y += 4; p.rect(M, y, plein, 22, 'bande', 3); p.texte(M + 8, y + 14.5, ligne.jalon, P.italique, 9.5, 'doux'); y += 24;
        return;
      }
      const cellules = colonnes.map((c, i) => {
        const v = ligne.cellules[i];
        if (v == null || typeof v === 'object' && !v.titre && !v.tampon) return { h: 0, v };
        if (v.tampon) return { h: 16, v };
        if (typeof v === 'object') {
          const t = couper(P.gras, v.titre, 9.5, (c.larg ?? flex) - 10), d = v.detail ? couper(P.texte, v.detail, 8.5, (c.larg ?? flex) - 10) : [];
          return { h: t.length * 12.5 + d.length * 11, t, d };
        }
        return { h: 12.5, v: String(v) };
      });
      const h = Math.max(...cellules.map(c => c.h)) + 12;
      place(h, () => { p.texte(M, y + 12, `${titre} (suite)`, P.texte, 8.5, 'doux'); y += 16; entete(); });
      cellules.forEach((c, i) => {
        const col = colonnes[i], larg = col.larg ?? flex;
        if (c.v?.tampon) p.tampon(xs[i] + larg / 2, y + 6 + 7.5, P.titre, c.v.angle);
        else if (c.t) { let yy = y + 15; for (const l of c.t) { p.texte(xs[i], yy, l, P.gras, 9.5); yy += 12.5; } for (const l of c.d) { p.texte(xs[i], yy - 1, l, P.texte, 8.5, 'doux'); yy += 11; } }
        else if (c.v != null) p.texte(col.droite ? xs[i] + larg - (i === colonnes.length - 1 ? 0 : 14) : xs[i], y + 15, c.v, P.texte, 9.5, 'encre', col.droite ? 'droite' : 'gauche');
      });
      y += h;
      if (!lignes[n + 1]?.jalon) p.trait(M, y, L - M, y, 'trait', 0.5);
    });
    y += 22;
  };

  const E = doc.entretiens;
  if (E.lignes.length) {
    const angle = s => [-6, -2.5, -8, -4, -1.5, -7][[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 6];
    const lignes = [];
    E.lignes.forEach((e, i) => {
      if (e.ancien && !(i && E.lignes[i - 1].ancien) && E.jalon) lignes.push({ jalon: E.jalon });
      lignes.push({ cellules: [e.date, e.km ?? '', { titre: e.titre, detail: e.detail }, e.garage ? { tampon: true, angle: angle(e.date + e.titre) } : null, ...(E.prix ? [e.prix ?? ''] : [])] });
    });
    tableau(`Entretiens (${E.lignes.length})`, [{ titre: 'Date', larg: 64 }, { titre: 'Km', larg: 58, droite: true }, { titre: 'Opération' }, { larg: 62 }, ...(E.prix ? [{ titre: 'Prix', larg: 62, droite: true }] : [])], lignes);
  } else {
    titreSection('Entretiens'); y += 18; p.texte(M, y, 'Aucun entretien noté.', P.texte, 10); y += 24;
  }

  const C = doc.carburant;
  if (C?.lignes.length) {
    titreSection('Carburant');
    for (const l of couper(P.texte, C.resume, 10, plein)) { place(16); y += 15; p.texte(M, y, l, P.texte, 10); }
    y += 6;
    const autres = C.prix ? 3 : 2, cols = [{ titre: 'Date', larg: plein - autres * 110 }, { titre: 'Km', larg: 110, droite: true }, { titre: 'Litres', larg: 110, droite: true }, ...(C.prix ? [{ titre: 'Prix', larg: 110, droite: true }] : [])];
    const xs = cols.map((c, i) => M + cols.slice(0, i).reduce((a, d) => a + d.larg, 0)), fin = xs.at(-1) + cols.at(-1).larg;
    const cellule = (c, i, v, police, corps, couleur, yy) => p.texte(c.droite ? xs[i] + c.larg - (i === cols.length - 1 ? 0 : 14) : xs[i], yy, String(v), police, corps, couleur, c.droite ? 'droite' : 'gauche');
    const entete = () => { cols.forEach((c, i) => cellule(c, i, c.titre, P.texte, 8.5, 'doux', y + 14)); y += 20; p.trait(M, y, fin, y); };
    entete();
    for (const l of C.lignes) {
      place(22, () => { p.texte(M, y + 12, 'Carburant (suite)', P.texte, 8.5, 'doux'); y += 16; entete(); });
      [l.date, l.km ?? '', l.litres ?? '', ...(C.prix ? [l.prix ?? ''] : [])].forEach((v, i) => cellule(cols[i], i, v, P.texte, 9.5, 'encre', y + 15));
      y += 22; p.trait(M, y, fin, y);
    }
    y += 22;
  }

  if (doc.pied) { place(20); y += 4; for (const l of couper(P.italique, doc.pied, 8.5, plein)) { p.texte(M, y, l, P.italique, 8.5, 'doux'); y += 12; } }

  // Pied de chaque page : la moto à gauche, le numéro de page à droite.
  pages.forEach((pg, i) => {
    pg.trait(M, H - 44, L - M, H - 44, 'trait', 0.5);
    if (doc.rappel) pg.texte(M, H - 30, doc.rappel, P.texte, 8, 'doux');
    pg.texte(L - M, H - 30, `Page ${i + 1} sur ${pages.length}`, P.texte, 8, 'doux', 'droite');
  });

  /* Assemblage */
  const objets = []; // corps des objets (octets), numérotés à partir de 1
  const ajouter = corps => { objets.push(corps); return objets.length; };
  const reserver = () => { objets.push(null); return objets.length; };
  const flux = async (dict, octets, comprimer = true) => {
    const donnees = comprimer ? await compresser(octets) : octets;
    return concat([ascii(`<< ${dict}${comprimer ? ' /Filter /FlateDecode' : ''} /Length ${donnees.length} >>\nstream\n`), donnees, ascii('\nendstream')]);
  };

  const catalogue = reserver(), arbre = reserver();
  const policesRef = {};
  for (const [cle, pol] of Object.entries(P)) {
    const fichier = ajouter(await flux(`/Length1 ${pol.octets.length}`, pol.octets));
    const sousEnsemble = 'CMOTO' + 'ABCDEFGHIJ'[Object.keys(policesRef).length] + '+' + pol.nom;
    const descr = ajouter(ascii(`<< /Type /FontDescriptor /FontName /${sousEnsemble} /Flags ${pol.italique ? 96 : 32} /FontBBox [${pol.cadre.join(' ')}] /ItalicAngle ${f(pol.italique)} /Ascent ${pol.montee} /Descent ${pol.descente} /CapHeight ${pol.capitales} /StemV 80 /FontFile2 ${fichier} 0 R >>`));
    policesRef[cle] = ajouter(ascii(`<< /Type /Font /Subtype /TrueType /BaseFont /${sousEnsemble} /FirstChar 32 /LastChar 255 /Widths [${pol.largeurs.join(' ')}] /Encoding /WinAnsiEncoding /FontDescriptor ${descr} 0 R >>`));
  }
  const photoRef = img ? ajouter(await flux(`/Type /XObject /Subtype /Image /Width ${img.l} /Height ${img.h} /ColorSpace /${img.composantes === 1 ? 'DeviceGray' : img.composantes === 4 ? 'DeviceCMYK' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode`, doc.photo, false)) : null;
  const encre = ajouter(ascii('<< /Type /ExtGState /CA 0.85 /ca 0.85 >>'));
  const ressources = `<< /Font << ${Object.entries(policesRef).map(([k, n]) => `/${k} ${n} 0 R`).join(' ')} >> /ExtGState << /Encre ${encre} 0 R >>${photoRef ? ` /XObject << /Photo ${photoRef} 0 R >>` : ''} >>`;
  const refsPages = [];
  for (const pg of pages) {
    const contenu = ajouter(await flux('', ascii(pg.ops.join('\n'))));
    refsPages.push(ajouter(ascii(`<< /Type /Page /Parent ${arbre} 0 R /MediaBox [0 0 ${A4.map(f).join(' ')}] /Resources ${ressources} /Contents ${contenu} 0 R >>`)));
  }
  objets[arbre - 1] = ascii(`<< /Type /Pages /Kids [${refsPages.map(n => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  objets[catalogue - 1] = ascii(`<< /Type /Catalog /Pages ${arbre} 0 R /ViewerPreferences << /DisplayDocTitle true >> /Lang ${chaine('fr-FR')} >>`);
  const maintenant = new Date(), d2 = n => String(n).padStart(2, '0');
  const dateCreation = `D:${maintenant.getUTCFullYear()}${d2(maintenant.getUTCMonth() + 1)}${d2(maintenant.getUTCDate())}${d2(maintenant.getUTCHours())}${d2(maintenant.getUTCMinutes())}${d2(maintenant.getUTCSeconds())}Z`;
  const info = ajouter(ascii(`<< /Title ${texteInfo(doc.titreFichier || doc.titre)} /Creator ${texteInfo('Carnet moto')} /Producer ${texteInfo('Carnet moto')} /CreationDate (${dateCreation}) >>`));

  // En-tête, puis une ligne de commentaire en octets > 127 : le fichier est binaire.
  const morceaux = [ascii('%PDF-1.7\n'), new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A])];
  let position = morceaux.reduce((a, m) => a + m.length, 0);
  const positions = [];
  objets.forEach((corps, i) => {
    positions.push(position);
    const m = concat([ascii(`${i + 1} 0 obj\n`), corps, ascii('\nendobj\n')]);
    morceaux.push(m); position += m.length;
  });
  const xref = `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${positions.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objets.length + 1} /Root ${catalogue} 0 R /Info ${info} 0 R >>\nstartxref\n${position}\n%%EOF\n`;
  morceaux.push(ascii(xref));
  return concat(morceaux);
}

function concat(parties) {
  const r = new Uint8Array(parties.reduce((a, p) => a + p.length, 0));
  let i = 0;
  for (const p of parties) { r.set(p, i); i += p.length; }
  return r;
}
