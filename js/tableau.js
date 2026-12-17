// Courbe du kilométrage de l'accueil (SVG dessiné à la largeur de sa carte), avec une projection
// au rythme des 90 derniers jours et un repère qui suit le doigt (date et km du relevé le plus proche).
import { relevesKm, kmParJour, jourNum } from './carnet.js';

const NS = 'http://www.w3.org/2000/svg';
const nb = n => Math.round(n).toLocaleString('fr-FR');
const dateNum = j => new Date(j * 86400000);
const jourLong = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const PROJECTION = 30; // jours

/** Graduations « rondes » entre a et b (3 à 5). */
function graduations(a, b) {
  const brut = (b - a) / 4, p = 10 ** Math.floor(Math.log10(brut || 1));
  const pas = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= brut) ?? 10 * p;
  const out = [];
  for (let v = Math.ceil(a / pas) * pas; v <= b + 1e-9; v += pas) out.push(v);
  return out;
}

/** Résumé sous le titre : rythme et projection. */
export function resumeKm(entrees) {
  const R = relevesKm(entrees), v = kmParJour(R);
  if (R.length < 2 || v == null) return '';
  const fin = R[R.length - 1], dans = jourNum(fin.date) + PROJECTION;
  const quand = dateNum(dans).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return `Environ ${nb(v)} km par jour ces derniers mois, soit ≈ ${nb(fin.km + v * PROJECTION)} km vers le ${quand}`;
}

/** Dessine la courbe dans `boite` (vide si moins de deux relevés). */
export function courbeKm(boite, entrees) {
  const R = relevesKm(entrees);
  boite.replaceChildren();
  if (R.length < 2) { boite.innerHTML = '<p class="vide">La courbe apparaît après deux relevés du compteur.</p>'; return; }
  const v = kmParJour(R), fin = R[R.length - 1];
  const x0 = jourNum(R[0].date), xFin = jourNum(fin.date), x1 = v ? xFin + PROJECTION : xFin;
  const kmProj = v ? fin.km + v * PROJECTION : fin.km;
  const W = Math.max(260, boite.clientWidth), H = 190, g = 44, d = 10, haut = 14, bas = 24;
  const ticksY = graduations(R[0].km, kmProj), y0 = Math.min(R[0].km, ticksY[0]), y1 = Math.max(kmProj, ticksY[ticksY.length - 1]);
  const X = j => g + (j - x0) / (x1 - x0 || 1) * (W - g - d), Y = km => haut + (1 - (km - y0) / (y1 - y0 || 1)) * (H - haut - bas);
  const el = (nom, attrs, parent) => { const n = document.createElementNS(NS, nom); for (const [k, val] of Object.entries(attrs)) n.setAttribute(k, val); (parent ?? svg).append(n); return n; };

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
  svg.setAttribute('class', 'courbe'); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Kilométrage de ${nb(R[0].km)} km le ${jourLong(R[0].date)} à ${nb(fin.km)} km le ${jourLong(fin.date)}`);
  // Grille et graduations (km).
  for (const t of ticksY) {
    el('line', { x1: g, x2: W - d, y1: Y(t), y2: Y(t), class: 'grille' });
    const lab = el('text', { x: g - 6, y: Y(t) + 4, class: 'axe', 'text-anchor': 'end' });
    lab.textContent = t >= 10000 ? `${Math.round(t / 1000)}k` : nb(t);
  }
  // Mois en bas (au plus 4 étiquettes).
  const debut = dateNum(x0), mois = [];
  for (let m = new Date(Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth() + 1, 1)); m <= dateNum(x1); m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) mois.push(m);
  const pasMois = Math.max(1, Math.ceil(mois.length / 4));
  mois.filter((_, i) => i % pasMois === 0).forEach(m => {
    const lab = el('text', { x: X(m.getTime() / 86400000), y: H - 6, class: 'axe', 'text-anchor': 'middle' });
    lab.textContent = m.toLocaleDateString('fr-FR', { month: 'short', ...(m.getUTCMonth() === 0 || mois.length > 12 ? { year: '2-digit' } : {}) });
  });
  // Aire (voile léger), ligne, projection pointillée, point final.
  const pts = R.map(r => [X(jourNum(r.date)), Y(r.km)]);
  const ligne = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  el('path', { d: `${ligne}L${pts[pts.length - 1][0].toFixed(1)},${H - bas}L${pts[0][0].toFixed(1)},${H - bas}Z`, class: 'aire' });
  if (v) el('line', { x1: X(xFin), y1: Y(fin.km), x2: X(x1), y2: Y(kmProj), class: 'projection' });
  el('path', { d: ligne, class: 'trait' });
  el('circle', { cx: X(xFin), cy: Y(fin.km), r: 4, class: 'point' });
  // Repère qui suit le doigt.
  const repere = el('g', { class: 'repere', visibility: 'hidden' });
  const rl = el('line', { y1: haut, y2: H - bas }, repere), rp = el('circle', { r: 4, class: 'point' }, repere);
  const bulle = document.createElement('div'); bulle.className = 'bulle'; bulle.hidden = true;
  const montrer = ev => {
    const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width;
    let i = 0; pts.forEach(([x], k) => { if (Math.abs(x - px) < Math.abs(pts[i][0] - px)) i = k; });
    const [x, y] = pts[i];
    rl.setAttribute('x1', x); rl.setAttribute('x2', x); rp.setAttribute('cx', x); rp.setAttribute('cy', y);
    repere.setAttribute('visibility', 'visible');
    bulle.innerHTML = `<strong>${nb(R[i].km)} km</strong><span>${jourLong(R[i].date)}</span>`;
    bulle.hidden = false;
    bulle.style.left = `${Math.min(Math.max(x / W * r.width, 70), r.width - 70)}px`;
    bulle.style.top = `${y / H * r.height}px`;
  };
  const cacher = () => { repere.setAttribute('visibility', 'hidden'); bulle.hidden = true; };
  svg.addEventListener('pointermove', montrer); svg.addEventListener('pointerdown', montrer);
  svg.addEventListener('pointerleave', cacher);
  boite.append(svg, bulle);
}

/** Les relevés en tableau (lecture sans la courbe). */
export function tableReleves(entrees) {
  const R = relevesKm(entrees);
  if (R.length < 2) return '';
  return `<details class="releves"><summary>Voir les ${R.length} relevés</summary><table><thead><tr><th>Date</th><th class="nombre">Compteur</th></tr></thead><tbody>${[...R].reverse().map(r => `<tr><td>${new Date(r.date + 'T12:00').toLocaleDateString('fr-FR')}</td><td class="nombre">${nb(r.km)} km</td></tr>`).join('')}</tbody></table></details>`;
}
