// Carnet moto : routeur par ancre et écrans.
//   #/              accueil : les 3 entretiens et le plein, le carburant du mois et de l'année
//   #/noter/<type>  saisie (graissage, nettoyage, pression, plein, autre) : les quatre premiers sont aussi les raccourcis de l'icône
//   #/modifier/<clé> modifier une ligne (clé = cle(entree), encodée)
//   #/historique    toutes les lignes : toucher pour modifier, × pour supprimer
//   #/bilan         carburant par mois ou par année
//   #/reglages      connexion GitHub, intervalles, import / export
//   #/importer      import d'un historique (CSV collé ou fichier)
import { TYPES, ENTRETIENS, etat, dernierKm, bilanCarburant, bilansPar, lireNombre, aujourdhui, cle, lireHistorique, ecrireCarnet } from './carnet.js';
import * as S from './stockage.js';
import { GitHub } from './github.js';

export const VERSION = '1.2.0'; // = sw.js (cm-app-X.Y.Z)

const $ = s => document.querySelector(s);
const app = $('#app');
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nb = (n, d = 0) => (n == null ? '–' : n.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 }));
const euros = (n, d = 2) => (n == null ? '–' : n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d }));
const fixe = (n, d) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const km = n => (n == null ? null : nb(n) + ' km');
const jourCourt = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const moisNom = p => { const s = new Date(p + '-15T12:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };
const ilya = j => (j == null ? 'Jamais noté' : j === 0 ? "Aujourd'hui" : j === 1 ? 'Hier' : `Il y a ${j} j`);

const ICONES = {
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  reglages: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  retour: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  modifier: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  suppr: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>',
};

function toast(texte) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = texte; t.setAttribute('role', 'status');
  document.body.append(t);
  setTimeout(() => t.classList.add('part'), 2200);
  setTimeout(() => t.remove(), 2600);
}

const entete = (titre, retour = true, droite = '') => `<header class="entete">${retour ? `<a class="bouton-icone" href="#/" aria-label="Retour">${ICONES.retour}</a>` : ''}<h1>${h(titre)}</h1>${droite}</header>`;

function ligneSync() {
  const n = S.attente().length, e = S.etatSync;
  if (!S.configure()) return '<a class="sync alerte" href="#/reglages">Pas encore relié à GitHub : les saisies restent sur ce téléphone. Régler →</a>';
  if (e.enCours) return '<p class="sync">Enregistrement…</p>';
  if (e.erreur) return `<p class="sync alerte">${h(e.erreur)}${n ? ` · ${n} en attente` : ''} <button class="lien" data-action="sync">Réessayer</button></p>`;
  if (n) return `<p class="sync">${n} en attente d'envoi <button class="lien" data-action="sync">Envoyer</button></p>`;
  return '<p class="sync">Enregistré dans carnet.csv sur GitHub</p>';
}

/* ---------- accueil ---------- */

function accueil() {
  const E = S.entrees(), R = S.reglages(), jour = aujourdhui(), compteur = dernierKm(E);
  const ligne = type => {
    const st = etat(E, type, R, jour), d = st.derniere, t = TYPES[type];
    const detail = type === 'plein'
      ? [ilya(st.jours), d?.litres != null ? nb(d.litres, 2) + ' L' : null, d?.prix != null ? euros(d.prix) : null].filter(Boolean).join(' · ')
      : [ilya(st.jours), km(d?.km)].filter(Boolean).join(' · ');
    const rouge = st.aFaire || !d;
    const titreBarre = type === 'plein' ? (st.habituel ? `${nb(st.kmDepuis)} km sur ${nb(st.habituel)} km habituels` : 'Autonomie : après 2 pleins avec les km') : `${Math.round(st.part * 100)} % de l'intervalle`;
    return `<a class="ligne${rouge ? ' a-faire' : ''}" href="#/noter/${type}">
      <span class="texte"><span class="nom">${h(t.long)}${st.aFaire ? ' <span class="etiquette">À faire</span>' : ''}</span><span class="detail">${h(detail)}</span></span>
      <span class="plus" aria-label="Noter : ${h(t.long)}">${ICONES.plus}</span>
      <span class="barre" title="${h(titreBarre)}"><i style="width:${Math.max(4, Math.round(st.part * 100))}%"></i></span>
    </a>`;
  };
  const mois = jour.slice(0, 7), annee = jour.slice(0, 4);
  const bilan = (nom, b) => `<div class="periode"><span class="nom">${h(nom)}</span><span class="detail">${b.pleins ? [euros(b.prix, 0), (b.estime ? '≈ ' : '') + nb(b.litres, 1) + ' L', b.conso ? (b.estime ? '≈ ' : '') + fixe(b.conso, 1) + ' L/100' : null].filter(Boolean).join(' · ') : 'Aucun plein'}</span></div>`;
  app.innerHTML = `
    ${entete('Carnet moto', false, `<a class="bouton-icone" href="#/reglages" aria-label="Réglages">${ICONES.reglages}</a>`)}
    ${compteur != null ? `<p class="compteur">Compteur : <strong>${nb(compteur)} km</strong></p>` : ''}
    <section class="lignes">${[...ENTRETIENS, 'plein'].map(ligne).join('')}</section>
    <a class="secondaire autre" href="#/noter/autre">${ICONES.plus} Autre entretien (garage, réparation…)</a>
    <section class="bloc">
      <h2>Carburant</h2>
      ${bilan(moisNom(mois), bilanCarburant(E, d => d.startsWith(mois)))}
      ${bilan(annee, bilanCarburant(E, d => d.startsWith(annee)))}
    </section>
    <nav class="liens"><a href="#/historique">Historique</a><a href="#/bilan">Bilan</a></nav>
    ${ligneSync()}`;
}

/* ---------- saisie et modification ---------- */

// type : saisie d'une nouvelle ligne ; existante : modification (le type peut alors changer).
function noter(type, existante = null) {
  if (existante) type = existante.type;
  const t = TYPES[type];
  if (!t) { location.hash = '#/'; return; }
  const E = S.entrees(), compteur = dernierKm(E), v = existante ?? {};
  const champ = (nom, val) => (val == null ? '' : h(nom === 'km' ? String(val) : String(val).replace('.', ',')));
  app.innerHTML = `
    ${entete(existante ? 'Modifier' : t.titre, true, existante ? `<button class="bouton-icone" data-action="supprimer" aria-label="Supprimer la ligne">${ICONES.suppr}</button>` : '')}
    <form class="formulaire" autocomplete="off">
      ${existante ? `<label>Ce qui a été fait<select name="type">${Object.values(TYPES).map(x => `<option value="${x.id}"${x.id === type ? ' selected' : ''}>${h(x.long)}</option>`).join('')}</select></label>` : ''}
      <label>Date<input name="date" type="date" value="${h(v.date ?? aujourdhui())}" max="${aujourdhui()}" required></label>
      <label>Kilométrage<input name="km" inputmode="numeric" placeholder="${compteur != null ? h(nb(compteur)) : 'ex. 12 450'}" value="${existante ? champ('km', v.km) : compteur ?? ''}" enterkeyhint="next"></label>
      <label data-pour="plein">Litres<input name="litres" inputmode="decimal" placeholder="ex. 12,5" value="${champ('litres', v.litres)}" enterkeyhint="next"></label>
      <label data-pour="plein autre"><span>Prix payé (€)<span class="facultatif" data-pour="autre"> (facultatif)</span></span><input name="prix" inputmode="decimal" placeholder="ex. 24,30" value="${champ('prix', v.prix)}" enterkeyhint="done"></label>
      <p class="aide" id="prix-litre" data-pour="plein"></p>
      <label><span data-pour-note>Note</span><input name="note" maxlength="200" value="${h(v.note ?? '')}"></label>
      <button class="principal" type="submit">Enregistrer</button>
    </form>
    ${ligneSync()}`;
  const f = $('form'), typeChoisi = () => f.type?.value ?? type;
  const adapter = () => {
    const ty = typeChoisi();
    for (const el of f.querySelectorAll('[data-pour]')) el.hidden = !el.dataset.pour.split(' ').includes(ty);
    f.querySelector('[data-pour-note]').innerHTML = ty === 'autre' ? 'Ce qui a été fait' : 'Note <span class="facultatif">(facultatif)</span>';
    f.note.placeholder = ty === 'autre' ? 'ex. joints spi de fourche, tension de la chaîne' : ty === 'plein' ? 'station, sans-plomb 98…' : '';
    f.note.required = ty === 'autre';
  };
  const maj = () => { const l = lireNombre(f.litres.value), p = lireNombre(f.prix.value); $('#prix-litre').textContent = l && p ? `Soit ${euros(p / l, 3)} le litre` : ''; };
  f.litres.addEventListener('input', maj); f.prix.addEventListener('input', maj); maj();
  f.type?.addEventListener('change', adapter); adapter();
  if (type === 'plein' && !existante) setTimeout(() => f.km.select(), 50);
  if (type === 'autre' && !existante) setTimeout(() => f.note.focus(), 50);
  f.addEventListener('submit', ev => {
    ev.preventDefault();
    const ty = typeChoisi(), plein = ty === 'plein';
    const entree = { date: f.date.value || aujourdhui(), type: ty, km: lireNombre(f.km.value), litres: plein ? lireNombre(f.litres.value) : null, prix: plein || ty === 'autre' ? lireNombre(f.prix.value) : null, note: f.note.value.trim() };
    if (entree.km != null) entree.km = Math.round(entree.km);
    if (plein && entree.litres == null && entree.prix == null) { toast('Indique au moins les litres ou le prix'); return; }
    if (ty === 'autre' && !entree.note) { toast('Écris ce qui a été fait'); return; }
    if (!existante && entree.km != null && compteur != null && entree.km < compteur - 20000) { toast('Ce kilométrage paraît trop bas'); return; }
    if (existante) {
      if (cle(entree) !== cle(existante)) S.faire({ op: 'modif', cle: cle(existante), entree });
      toast('Ligne modifiée');
      history.back();
    } else {
      S.faire({ op: 'ajout', entree });
      toast(`${TYPES[ty].nom} noté`);
      history.replaceState(null, '', '#/'); route();
    }
  });
  app.querySelector('[data-action=supprimer]')?.addEventListener('click', () => {
    if (!confirm('Supprimer cette ligne du carnet ?')) return;
    S.faire({ op: 'suppr', cle: cle(existante) }); toast('Ligne supprimée'); history.back();
  });
}

function modifier(arg) {
  let c = ''; try { c = decodeURIComponent(arg ?? ''); } catch { /* adresse abîmée */ }
  const e = S.entrees().find(x => cle(x) === c);
  if (!e) { toast('Cette ligne n\'existe plus'); location.replace('#/historique'); return; }
  noter(null, e);
}

/* ---------- historique ---------- */

const FILTRES = { tout: ['Tout', () => true], plein: ['Pleins', e => e.type === 'plein'], chaine: ['Chaîne', e => e.type === 'graissage' || e.type === 'nettoyage'], pression: ['Pneus', e => e.type === 'pression'], autre: ['Autres', e => e.type === 'autre'] };
let filtre = 'tout';
function historique() {
  const E = S.entrees().map((e, i) => [e, i]).sort((a, b) => b[0].date.localeCompare(a[0].date) || b[1] - a[1]).map(([e]) => e).filter(FILTRES[filtre][1]);
  let mois = '';
  const lignes = E.map(e => {
    const m = e.date.slice(0, 7), titre = m !== mois ? `<h2 class="mois">${h(moisNom(m))}</h2>` : ''; mois = m;
    const autre = e.type === 'autre' && e.note; // la note dit ce qui a été fait : elle sert de titre
    const detail = [km(e.km), e.litres != null ? nb(e.litres, 2) + ' L' : null, e.prix != null ? euros(e.prix) : null, autre ? null : e.note || null].filter(Boolean).join(' · ');
    return `${titre}<div class="entree"><a class="toucher" href="#/modifier/${encodeURIComponent(cle(e))}"><span class="jour">${h(jourCourt(e.date))}</span><span class="texte"><span class="nom">${h(autre ? e.note : TYPES[e.type].long)}</span><span class="detail">${h(detail || 'Toucher pour modifier')}</span></span></a>
      <button class="bouton-icone" data-suppr="${h(cle(e))}" aria-label="Supprimer">${ICONES.suppr}</button></div>`;
  }).join('');
  app.innerHTML = `${entete('Historique')}
    <div class="puces">${Object.entries(FILTRES).map(([k, [nom]]) => `<button class="puce${k === filtre ? ' active' : ''}" data-filtre="${k}">${nom}</button>`).join('')}</div>
    ${lignes ? lignes + '<p class="aide">Touche une ligne pour la modifier.</p>' : '<p class="vide">Rien de noté pour l\'instant.</p>'}
    ${ligneSync()}`;
}

/* ---------- bilan ---------- */

let par = 'mois';
// « 42,1 L » si tous les pleins ont leurs litres ; sinon on dit combien sont notés et ce qui est estimé.
function litresDetail(b) {
  const notes = `${nb(b.litresNotes, 1)} L notés sur ${b.pleinsAvecLitres} plein${b.pleinsAvecLitres > 1 ? 's' : ''}`;
  if (b.pleinsAvecLitres === b.pleins) return `${nb(b.litres, 1)} L`;
  if (b.estime) return `≈ ${nb(b.litres, 1)} L<small>${b.pleinsAvecLitres ? notes + ', le reste' : 'tout'} estimé d'après le prix</small>`;
  return b.pleinsAvecLitres ? notes : '–';
}
function bilan() {
  const E = S.entrees(), B = bilansPar(E, par);
  const entretiens = p => [...ENTRETIENS, 'autre'].map(t => [t, E.filter(e => e.type === t && e.date.startsWith(p)).length]).filter(([, n]) => n).map(([t, n]) => `${n} ${t === 'autre' ? `autre${n > 1 ? 's' : ''} entretien${n > 1 ? 's' : ''}` : TYPES[t].nom.toLowerCase() + (n > 1 ? 's' : '')}`).join(' · ');
  const garage = p => E.filter(e => e.type === 'autre' && e.prix != null && e.date.startsWith(p)).reduce((t, e) => t + e.prix, 0);
  const carte = b => `<section class="bloc periode-bilan">
    <h2>${h(par === 'mois' ? moisNom(b.periode) : b.periode)}</h2>
    <dl>
      <dt>Dépensé</dt><dd>${euros(b.prix)}</dd>
      <dt>Pleins</dt><dd>${b.pleins}</dd>
      <dt>Litres</dt><dd>${litresDetail(b)}</dd>
      <dt>Distance</dt><dd>${b.km ? nb(b.km) + ' km' : '–'}</dd>
      <dt>Consommation</dt><dd>${b.conso ? (b.estime ? '≈ ' : '') + fixe(b.conso, 1) + ' L/100 km' : '–'}</dd>
      <dt>Coût aux 100 km</dt><dd>${b.cout100 ? euros(b.cout100) : '–'}</dd>
      <dt>Prix moyen du litre</dt><dd>${b.prixLitre ? euros(b.prixLitre, 3) : '–'}</dd>
    </dl>
    ${entretiens(b.periode) ? `<p class="detail">Entretiens : ${h(entretiens(b.periode))}</p>` : ''}
    ${garage(b.periode) ? `<p class="detail">Autres entretiens payés : ${euros(garage(b.periode))}</p>` : ''}
  </section>`;
  app.innerHTML = `${entete('Bilan')}
    <div class="puces"><button class="puce${par === 'mois' ? ' active' : ''}" data-par="mois">Par mois</button><button class="puce${par === 'annee' ? ' active' : ''}" data-par="annee">Par année</button></div>
    ${B.length ? B.map(carte).join('') : '<p class="vide">Le bilan apparaît après le premier plein.</p>'}
    <p class="aide">La consommation se calcule d'un plein à l'autre (réservoir rempli à chaque fois) : il faut le kilométrage de chaque plein. « ≈ » : des pleins sans litres notés, estimés d'après leur prix et le prix moyen du litre.</p>`;
}

/* ---------- réglages ---------- */

function reglages() {
  const c = S.config(), R = S.reglages(), e = S.etatSync;
  const intervalle = t => `<fieldset class="intervalle"><legend>${h(TYPES[t].long)}</legend>
    <label>Tous les<input name="${t}-jours" inputmode="numeric" value="${R[t].jours ?? ''}"> jours</label>
    <label>ou<input name="${t}-km" inputmode="numeric" value="${R[t].km ?? ''}" placeholder="–"> km</label></fieldset>`;
  app.innerHTML = `${entete('Réglages')}
    <form class="formulaire" id="connexion">
      <h2>Connexion GitHub</h2>
      <p class="aide">Le carnet est le fichier <strong>carnet.csv</strong> de ton dépôt privé. Il faut un jeton « fine-grained » limité à ce dépôt, avec Contents : Read and write.</p>
      <label>Dépôt<input name="depot" value="${h(c.depot)}" autocapitalize="off" spellcheck="false"></label>
      <label>Jeton<input name="jeton" type="password" value="${h(c.jeton)}" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></label>
      <button class="principal" type="submit">Enregistrer et tester</button>
      <p class="aide" id="resultat">${e.erreur ? h(e.erreur) : e.derniere ? 'Dernier envoi : ' + new Date(e.derniere).toLocaleString('fr-FR') : ''}</p>
    </form>
    <form class="formulaire" id="intervalles">
      <h2>Rappels</h2>
      ${ENTRETIENS.map(intervalle).join('')}
      <button class="secondaire" type="submit">Enregistrer les rappels</button>
    </form>
    <section class="bloc">
      <h2>Données</h2>
      <a class="secondaire" href="#/importer">Importer un historique</a>
      <button class="secondaire" data-action="exporter">Télécharger le carnet (CSV)</button>
      ${S.configure() ? `<a class="secondaire" href="https://github.com/${h(c.depot)}/blob/HEAD/${S.FICHIER}" target="_blank" rel="noopener">Voir le fichier sur GitHub</a>` : ''}
    </section>
    <p class="version">Carnet moto ${VERSION}</p>`;
  $('#connexion').addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = ev.target, res = $('#resultat');
    S.setConfig({ depot: f.depot.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''), jeton: f.jeton.value.trim() });
    res.textContent = 'Test…';
    try { await new GitHub(S.config()).repoInfo(); } catch (err) { res.textContent = err.message; return; }
    res.textContent = (await S.synchroniser()) ? 'Connexion réussie.' : S.etatSync.erreur;
  });
  $('#intervalles').addEventListener('submit', ev => {
    ev.preventDefault();
    const f = ev.target, r = {};
    for (const t of ENTRETIENS) r[t] = { jours: lireNombre(f[`${t}-jours`].value), km: lireNombre(f[`${t}-km`].value) };
    S.setReglages(r); toast('Rappels enregistrés');
  });
}

/* ---------- import ---------- */

let lu = null;
function importer() {
  app.innerHTML = `${entete('Importer un historique')}
    <div class="formulaire">
      <p class="aide">Un fichier CSV (exporté d'Excel, de Google Sheets ou d'une autre app), ou des lignes collées. Colonnes reconnues par leur nom : date, km (ou kilométrage), litres, prix (ou montant), et facultatif : type, note. Sans colonne « type », ce sont des pleins.</p>
      <label>Fichier<input type="file" accept=".csv,.txt,text/csv,text/plain" id="fichier"></label>
      <label>Ou colle les lignes<textarea id="colle" rows="7" placeholder="Date;Km;Litres;Prix&#10;05/12/2026;10250;12,5;23,75"></textarea></label>
      <div id="apercu"></div>
    </div>`;
  const montrer = texte => {
    lu = lireHistorique(texte);
    const ex = lu.entrees.slice(0, 5).map(e => `<li>${h(e.date)} · ${h(TYPES[e.type].nom)} · ${[km(e.km), e.litres != null ? nb(e.litres, 2) + ' L' : null, e.prix != null ? euros(e.prix) : null].filter(Boolean).join(' · ')}</li>`).join('');
    $('#apercu').innerHTML = lu.entrees.length
      ? `<p><strong>${lu.entrees.length} lignes reconnues</strong>${lu.ignorees ? `, ${lu.ignorees} ignorées` : ''} (colonnes : ${h(lu.colonnes.join(', '))})</p><ul class="exemples">${ex}</ul><button class="principal" data-action="importer">Ajouter au carnet</button>`
      : texte.trim() ? '<p class="alerte">Aucune ligne reconnue : il faut au moins une date et un kilométrage, des litres ou un prix.</p>' : '';
  };
  $('#fichier').addEventListener('change', async ev => { const f = ev.target.files[0]; if (f) montrer(await f.text()); });
  $('#colle').addEventListener('input', ev => montrer(ev.target.value));
}

/* ---------- actions communes ---------- */

app.addEventListener('click', ev => {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.action === 'sync') S.synchroniser();
  else if (b.dataset.filtre) { filtre = b.dataset.filtre; historique(); }
  else if (b.dataset.par) { par = b.dataset.par; bilan(); }
  else if (b.dataset.suppr && confirm('Supprimer cette ligne du carnet ?')) { S.faire({ op: 'suppr', cle: b.dataset.suppr }); toast('Ligne supprimée'); }
  else if (b.dataset.action === 'importer' && lu?.entrees.length) { S.faire({ op: 'import', entrees: lu.entrees }); toast(`${lu.entrees.length} lignes ajoutées`); lu = null; location.hash = '#/historique'; }
  else if (b.dataset.action === 'exporter') {
    const url = URL.createObjectURL(new Blob(['\uFEFF' + ecrireCarnet(S.entrees())], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `carnet-moto-${aujourdhui()}.csv` });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
});

const ECRANS = { '': accueil, historique, bilan, reglages, importer };
let ecran = '';
function route() {
  const [nom, arg] = location.hash.replace(/^#\/?/, '').split('/');
  ecran = nom === 'noter' || nom === 'modifier' ? nom : nom in ECRANS ? nom : '';
  if (ecran === 'noter') noter(arg); else if (ecran === 'modifier') modifier(arg); else ECRANS[ecran]();
  window.scrollTo(0, 0);
}
// Après un envoi ou une relecture : on redessine les écrans de lecture (pas un formulaire en cours de saisie).
S.surChangement(() => {
  if (ecran === '' || ecran === 'historique' || ecran === 'bilan') { const y = scrollY; ECRANS[ecran](); window.scrollTo(0, y); }
  else { const s = document.querySelector('.sync'); if (s) s.outerHTML = ligneSync(); }
});
addEventListener('hashchange', route);
addEventListener('online', () => S.synchroniser());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') S.synchroniser(); });
route();
S.synchroniser();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  let recharge = false; const avait = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recharge && avait) { recharge = true; if (ecran !== 'noter' && ecran !== 'modifier') location.reload(); } });
}
