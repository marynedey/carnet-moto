// Carnet moto : routeur par ancre et écrans.
//   #/              accueil : les 3 entretiens et le plein, le carburant du mois et de l'année
//   #/noter/<type>  saisie (graissage, nettoyage, pression, plein : aussi les raccourcis de l'icône ; autre : un autre entretien, par catégorie)
//   #/modifier/<clé> modifier une ligne (clé = cle(entree), encodée)
//   #/historique    toutes les lignes : toucher pour modifier, × pour supprimer
//   #/bilan         carburant par mois ou par année
//   #/reglages      connexion GitHub, intervalles, import / export
//   #/importer      import d'un historique (CSV collé ou fichier)
//   #/motos         mes motos : choisir celle qu'on regarde, en ajouter une
//   #/moto/<id>     profil d'une moto (nom, modèle, année, immatriculation, n° de série) ; #/moto/nouvelle
//   #/fiche         carnet d'entretien de la moto pour un acheteur (à enregistrer en PDF)
import { TYPES, ENTRETIENS, CATEGORIES, LIBRES, avantAchat, aMoi, adresseFacture, libelle, etat, echeance, statut, relevesKm, chiffresAnnee, couts, coutMoyenMois, periodes, estEntretien, dernierKm, bilanCarburant, lireNombre, aujourdhui, cle, lireHistorique, ecrireCarnet, motoPourEcrire, nouvelId } from './carnet.js';
import * as S from './stockage.js';
import { courbeKm, resumeKm, tableReleves } from './tableau.js';
import { GitHub } from './github.js';

export const VERSION = '1.11.0'; // = sw.js (cm-app-X.Y.Z)

const $ = s => document.querySelector(s);
const app = $('#app');
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nb = (n, d = 0) => (n == null ? '–' : n.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 }));
const euros = (n, d = 2) => (n == null ? '–' : n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d }));
const fixe = (n, d) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const km = n => (n == null ? null : nb(n) + ' km');
const jourCourt = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const moisNom = p => { const s = new Date(p + '-15T12:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };
const dateLongue = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const ilya = j => (j == null ? 'Jamais noté' : j === 0 ? "Aujourd'hui" : j === 1 ? 'Hier' : `Il y a ${j} j`);

const ICONES = {
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  reglages: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  retour: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  modifier: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  bas: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  suppr: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  chevron: '<svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  cle: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.5" cy="15.5" r="4"/><path d="M10.5 12.5L20 3M16 7l3 3M14 9l2 2"/></svg>',
  facture: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14.5 3v4.5H19M9 12h7M9 16h5"/></svg>',
  coche: '<svg class="coche" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  // onglets
  moto: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 18.5a8.5 8.5 0 1 1 14.8 0"/><path d="M12 14.5l3.6-4.6"/><circle cx="12" cy="14.5" r="1.3"/></svg>',
  historique: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" stroke-width="3"/></svg>',
  bilan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18"/><path d="M6.5 16v-4M12 16V5.5M17.5 16V9"/></svg>',
  // état d'un rappel (forme en plus de la couleur et du mot)
  retard: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/></svg>',
  bientot: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/></svg>',
};

function toast(texte) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = texte; t.setAttribute('role', 'status');
  document.body.append(t);
  setTimeout(() => t.classList.add('part'), 2200);
  setTimeout(() => t.remove(), 2600);
}

// Retour : à l'écran d'où l'on vient (historique du navigateur), ou à l'écran « parent » si l'app a été ouverte
// directement sur celui-ci (raccourci de l'icône, lien). history.state.n = nombre d'écrans de l'app avant celui-ci.
const profondeur = () => history.state?.n ?? 0;
function retour(parent = '#/') { if (profondeur() > 0) history.back(); else remplacer(parent); }
/** Remplace l'écran affiché par un autre (sans nouvelle entrée d'historique, même numéro). */
function remplacer(adresse) { history.replaceState({ n: profondeur() }, '', adresse); route(); }
const entete = (titre, parent = '#/', droite = '') => `<header class="entete"><button class="bouton-icone" data-retour="${h(parent)}" aria-label="Retour">${ICONES.retour}</button><h1>${h(titre)}</h1>${droite}</header>`;
// Écrans des onglets : un grand titre, pas de bouton Retour (on change d'écran par les onglets).
const titreOnglet = (titre, droite = '') => `<header class="entete"><h1>${h(titre)}</h1>${droite}</header>`;

function ligneSync() {
  const n = S.attente().length, e = S.etatSync;
  if (!S.configure()) return '<a class="sync" href="#/reglages">Pas encore relié à GitHub : les saisies restent sur ce téléphone. Touche ici pour le relier.</a>';
  if (e.enCours) return '<p class="sync">Enregistrement…</p>';
  if (e.erreur) return `<p class="sync alerte">${h(e.erreur)}${n ? ` (${n} en attente)` : ''} <button class="lien" data-action="sync">Réessayer</button></p>`;
  if (n) return `<p class="sync">${n} en attente d'envoi <button class="lien" data-action="sync">Envoyer</button></p>`;
  return '<p class="sync">Enregistré dans carnet.csv sur GitHub</p>';
}

/* ---------- accueil ---------- */

// État d'un rappel : un mot, une forme et une couleur (pas seulement la couleur).
const ETATS = { retard: 'À faire', bientot: 'Bientôt', ok: 'À jour' };
const pastille = st => `<span class="etat ${st}">${ICONES[st]}${ETATS[st]}</span>`;
const minuscule = t => t.replace(/^./, c => c.toLowerCase());

// Le compteur kilométrique à rouleaux. Les chiffres tournent jusqu'à leur valeur à la première ouverture de l'accueil.
let compteurVu = false;
function compteurMeca(km, releve) {
  if (km == null) return '<p class="compteur-meca"><span class="releve" style="margin-left:0;text-align:left">Pas encore de relevé du compteur</span></p>';
  const chiffres = String(Math.round(km)).padStart(6, '0').split('');
  return `<p class="compteur-meca" aria-label="Compteur : ${h(nb(km))} km${releve ? `, relevé le ${h(jourCourt(releve))}` : ''}">
    <span class="rouleaux" aria-hidden="true">${chiffres.map((c, i) => `<span class="rouleau"><span class="bande" style="--n:${compteurVu ? c : 0};--i:${i}" data-n="${c}">${'0123456789'.split('').map(d => `<span>${d}</span>`).join('')}</span></span>`).join('')}</span>
    <span class="unite" aria-hidden="true">km</span>
    ${releve ? `<span class="releve" aria-hidden="true">relevé le<br>${h(jourCourt(releve))}</span>` : ''}
  </p>`;
}
function faireRouler() {
  const c = app.querySelector('.compteur-meca');
  if (!c || compteurVu) return;
  compteurVu = true;
  c.getBoundingClientRect(); // les rouleaux partent de 0…
  c.classList.add('roule');
  requestAnimationFrame(() => requestAnimationFrame(() => { for (const b of c.querySelectorAll('.bande')) b.style.setProperty('--n', b.dataset.n); }));
}

function accueil() {
  const E = S.entrees(), R = S.reglages(), jour = aujourdhui(), compteur = dernierKm(E), m = S.moto();
  const releves = relevesKm(E), dernierReleve = releves[releves.length - 1];
  // La courbe du kilométrage ne montre que mes relevés (depuis l'achat) : ceux des propriétaires précédents l'écraseraient.
  const EK = aMoi(E, m);
  // Les rappels : la chaîne (graissage et nettoyage sur une ligne), la pression, le plein. Toucher une ligne : la noter.
  const chaine = () => {
    const g = etat(E, 'graissage', R, jour), n = etat(E, 'nettoyage', R, jour), part = Math.max(g.part, n.part);
    const st = [statut(g), statut(n)].includes('retard') ? 'retard' : [statut(g), statut(n)].includes('bientot') ? 'bientot' : 'ok';
    return `<a class="ligne ${st}" href="#/noter/graissage">
      <span class="texte"><span class="tete"><span class="nom">Chaîne</span>${pastille(st)}</span>
        <span class="detail">Graissage ${h(minuscule(echeance(g)))}</span><span class="detail">Nettoyage ${h(minuscule(echeance(n)))}</span></span>
      <span class="plus" aria-label="Noter : Chaîne">${ICONES.plus}</span>
      <span class="barre"><i style="width:${Math.max(4, Math.round(part * 100))}%"></i></span>
    </a>`;
  };
  const ligne = type => {
    if (type === 'chaine') return chaine();
    const st = etat(E, type, R, jour), d = st.derniere, t = TYPES[type];
    // Ce qui compte : quand refaire l'entretien (le dernier est dans l'historique). Le plein : environ combien de km il reste.
    const detail = type === 'plein'
      ? (!d ? 'Jamais noté' : st.kmRestants != null ? (st.kmRestants > 0 ? `Dans ≈ ${nb(st.kmRestants)} km` : 'Bientôt') : `Dernier le ${jourCourt(d.date)}`)
      : echeance(st);
    const nom = type === 'pression' ? 'Pneus' : type === 'plein' ? 'Plein' : t.long;
    return `<a class="ligne ${type === 'plein' ? 'ok' : statut(st)}" href="#/noter/${type}">
      <span class="texte"><span class="tete"><span class="nom">${h(nom)}</span>${type === 'plein' ? '' : pastille(statut(st))}</span><span class="detail">${type === 'pression' ? 'Pression ' + h(minuscule(detail)) : h(detail)}</span></span>
      <span class="plus" aria-label="Noter : ${h(t.long)}">${ICONES.plus}</span>
      <span class="barre"><i style="width:${Math.max(4, Math.round(st.part * 100))}%"></i></span>
    </a>`;
  };
  const annee = jour.slice(0, 4), A = chiffresAnnee(E, annee, m), C = couts(E, m, annee, jour);
  const s_ = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
  const recents = [...E].map((e, i) => [e, i]).sort((a, b) => b[0].date.localeCompare(a[0].date) || b[1] - a[1]).slice(0, 4).map(([e]) => e);
  const photo = S.photo(m.id), idm = encodeURIComponent(m.id);
  app.innerHTML = `
    <header class="entete"><a class="choix-moto" href="#/motos" aria-label="Changer de moto"><h1>${h(m.nom)}</h1>${ICONES.bas}</a></header>
    <div class="tableau">
      <div class="colonne">
        <a class="moto-carte" href="#/moto/${idm}" aria-label="${h(m.nom)}${compteur != null ? `, compteur ${h(nb(compteur))} km` : ''} : ouvrir le profil">
          <img src="${h(photo ?? 'icons/moto-defaut.jpg')}" alt="" class="${photo ? 'photo' : 'dessin'}">
          <div class="moto-infos">
            ${compteurMeca(compteur, dernierReleve?.date)}
            ${m.modele || m.immat ? `<p class="identite-moto" style="margin:0"><span class="modele">${h([m.modele, m.annee].filter(Boolean).join(' de '))}</span>${m.immat ? `<span class="immat">${h(m.immat)}</span>` : ''}</p>` : '<span class="inviter">Ajouter la photo et le modèle</span>'}
          </div>
        </a>
        <p class="annee">En ${annee}, <strong>${nb(A.km)}</strong> km parcourus, <strong>${A.entretiens}</strong> ${s_(A.entretiens, 'entretien')}${A.garage ? ` dont <strong>${A.garage}</strong> au garage` : ''}, et <a href="#/bilan"><strong>${euros(C.total, 0)}</strong> dépensés</a>.</p>
        <div class="section-titre"><h2>À prévoir</h2></div>
        <section class="groupe rappels" aria-label="À prévoir">
          ${['chaine', 'pression', 'plein'].map(ligne).join('')}
          <a class="rangee action" href="#/noter/autre">${ICONES.plus}Autre entretien ou frais</a>
        </section>
        <div class="section-titre"><h2>Activité récente</h2><a href="#/historique">Tout voir</a></div>
        <section class="groupe activite" aria-label="Activité récente">
          ${recents.length ? `<ol class="fil">${recents.map(e => `<li><span class="jour">${h(jourCourt(e.date))}</span><span class="texte"><span class="nom">${h(libelle(e))}${e.garage ? '<span class="tampon">Garage</span>' : ''}</span><span class="detail">${h([TYPES[e.type].libre ? CATEGORIES[e.type] : null, km(e.km), e.prix != null ? euros(e.prix) : null].filter(Boolean).join(', '))}</span></span></li>`).join('')}</ol>` : '<p class="vide rangee">Rien de noté pour l\'instant.</p>'}
        </section>
      </div>
      <div class="colonne">
        <div class="section-titre"><h2>Kilométrage</h2></div>
        <section class="carte km-carte" aria-label="Kilométrage">
          ${resumeKm(EK) ? `<p class="detail">${h(resumeKm(EK))}</p>` : ''}
          <div class="courbe-boite"></div>
          ${tableReleves(EK)}
        </section>
        <div class="section-titre"><h2>Ce que coûte la moto en ${annee}</h2></div>
        <section class="carte couts" aria-label="Ce que coûte la moto en ${annee}">
          ${blocCouts(C)}
          ${!m.assurances?.length ? `<a class="rangee action" href="#/moto/${idm}">Ajouter l'assurance${ICONES.chevron}</a>` : ''}
          <a class="rangee action" href="#/bilan">Le bilan, mois par mois${ICONES.chevron}</a>
        </section>
      </div>
    </div>
    ${ligneSync()}`;
  courbeKm($('.courbe-boite'), EK);
  faireRouler();
}
// La courbe se redessine à la largeur de sa carte.
let largeur = innerWidth;
addEventListener('resize', () => { if (ecran === '' && innerWidth !== largeur) { largeur = innerWidth; const b = $('.courbe-boite'); if (b) courbeKm(b, aMoi(S.entrees(), S.moto())); } });

/* ---------- saisie et modification ---------- */

// type : saisie d'une nouvelle ligne ; existante : modification (le type peut alors changer).
function noter(type, existante = null) {
  if (existante) type = existante.type;
  // La chaîne : une seule saisie (graissage), avec une case « nettoyée aussi » (→ type nettoyage).
  const nettoyee = type === 'nettoyage';
  if (nettoyee) type = 'graissage';
  const t = TYPES[type];
  if (!t) { remplacer('#/'); return; }
  const E = S.entrees(), compteur = dernierKm(E), v = existante ?? {}, M = S.motos();
  const motoDeLaLigne = existante ? existante.moto || M[0].id : S.moto().id;
  const champ = (nom, val) => (val == null ? '' : h(nom === 'km' ? String(val) : String(val).replace('.', ',')));
  app.innerHTML = `
    ${entete(existante ? 'Modifier' : type === 'graissage' ? 'Chaîne' : t.titre, existante ? '#/historique' : '#/', existante ? `<button class="bouton-icone" data-action="supprimer" aria-label="Supprimer la ligne">${ICONES.suppr}</button>` : '')}
    <form class="formulaire" autocomplete="off">
      ${existante ? `<label>Catégorie<select name="type">${Object.values(TYPES).filter(x => !x.libre && x.id !== 'nettoyage').map(x => `<option value="${x.id}"${x.id === type ? ' selected' : ''}>${h(x.id === 'graissage' ? 'Chaîne (graissage, nettoyage)' : x.long)}</option>`).join('')}<optgroup label="Autre entretien">${LIBRES.map(id => `<option value="${id}"${id === type ? ' selected' : ''}>${h(CATEGORIES[id])}</option>`).join('')}</optgroup></select></label>`
        : t.libre ? `<fieldset class="categories"><legend>Catégorie</legend>${LIBRES.map(id => `<label class="puce"><input type="radio" name="categorie" value="${id}" required>${h(CATEGORIES[id])}</label>`).join('')}</fieldset>` : ''}
      ${existante && M.length > 1 ? `<label>Moto<select name="moto">${M.map(m => `<option value="${h(m.id)}"${m.id === motoDeLaLigne ? ' selected' : ''}>${h(m.nom)}</option>`).join('')}</select></label>` : ''}
      <label>Kilométrage<input name="km" inputmode="numeric" placeholder="${compteur != null ? h(nb(compteur)) : 'ex. 12 450'}" value="${existante ? champ('km', v.km) : compteur ?? ''}" enterkeyhint="next"${existante ? '' : ' autofocus'}></label>
      <label data-pour="plein">Litres<input name="litres" inputmode="decimal" placeholder="ex. 12,5" value="${champ('litres', v.litres)}" enterkeyhint="next"></label>
      <label data-pour="plein libre graissage pression"><span>Prix payé (€)<span class="facultatif" data-pour="libre graissage pression"> (facultatif)</span></span><input name="prix" inputmode="decimal" placeholder="ex. 24,30" value="${champ('prix', v.prix)}" enterkeyhint="done"></label>
      <p class="aide prix-litre" id="prix-litre" data-pour="plein"></p>
      <label>Date<input name="date" type="date" value="${h(v.date ?? aujourdhui())}" max="${aujourdhui()}" required></label>
      <div class="cases" data-pour="graissage pression libre"><label class="case" data-pour="graissage"><input type="checkbox" name="nettoyee"${nettoyee ? ' checked' : ''}> J'ai aussi nettoyé la chaîne${!existante && etat(E, 'nettoyage', S.reglages()).aFaire ? ' <span class="etiquette">Nettoyage à faire</span>' : ''}</label>
      <label class="case" data-pour="graissage pression libre"><input type="checkbox" name="garage"${v.garage ? ' checked' : ''}> Fait par le garage</label></div>
      <label><span data-pour-note>Note</span><input name="note" maxlength="200" value="${h(v.note ?? '')}"></label>
      ${existante || t.libre ? `<label><span>Facture <span class="facultatif">(nom du fichier sur le NAS, facultatif)</span></span><input name="facture" maxlength="200" value="${h(v.facture ?? '')}" autocapitalize="off" spellcheck="false" placeholder="ex. 2026-05-07 Garage.pdf"></label>` : ''}
      ${v.facture ? `<button class="secondaire" type="button" data-facture="${h(v.facture)}">${ICONES.facture}Ouvrir la facture</button>` : ''}
      <button class="principal" type="submit">Enregistrer</button>
    </form>
    ${ligneSync()}`;
  const f = $('form'), typeChoisi = () => f.type?.value ?? f.querySelector('[name=categorie]:checked')?.value ?? type;
  const adapter = () => {
    const ty = typeChoisi(), libre = Boolean(TYPES[ty].libre);
    for (const el of f.querySelectorAll('[data-pour]')) el.hidden = !el.dataset.pour.split(' ').some(p => p === ty || (p === 'libre' && libre));
    f.querySelector('[data-pour-note]').innerHTML = TYPES[ty].frais ? 'Pour quoi' : libre ? 'Ce qui a été fait' : 'Note <span class="facultatif">(facultatif)</span>';
    f.note.placeholder = libre ? (TYPES[ty].exemple ? 'ex. ' + TYPES[ty].exemple : '') : ty === 'plein' ? 'station, sans-plomb 98…' : '';
    f.note.required = libre;
  };
  for (const r of f.querySelectorAll('[name=categorie]')) r.addEventListener('change', adapter);
  const maj = () => { const l = lireNombre(f.litres.value), p = lireNombre(f.prix.value); $('#prix-litre').textContent = l && p ? `Soit ${euros(p / l, 3)} le litre` : ''; };
  f.litres.addEventListener('input', maj); f.prix.addEventListener('input', maj); maj();
  f.type?.addEventListener('change', adapter); adapter();
  // Nouvelle saisie : le curseur dans le kilométrage (tout sélectionné : on tape par-dessus), le clavier s'ouvre.
  if (!existante) { f.km.focus(); f.km.select(); }

  f.addEventListener('submit', ev => {
    ev.preventDefault();
    const choisi = typeChoisi(), ty = choisi === 'graissage' && f.nettoyee.checked ? 'nettoyage' : choisi;
    const plein = ty === 'plein', libre = Boolean(TYPES[ty].libre);
    const entree = { date: f.date.value || aujourdhui(), type: ty, km: lireNombre(f.km.value), litres: plein ? lireNombre(f.litres.value) : null, prix: lireNombre(f.prix.value), note: f.note.value.trim() };
    const m = motoPourEcrire(f.moto?.value ?? motoDeLaLigne, M); if (m) entree.moto = m;
    if (!plein && f.garage.checked) entree.garage = true;
    if (f.facture?.value.trim()) entree.facture = f.facture.value.trim();
    if (entree.km != null) entree.km = Math.round(entree.km);
    if (plein && entree.litres == null && entree.prix == null) { toast('Indique au moins les litres ou le prix'); return; }
    if (libre && !entree.note) { toast('Écris ce qui a été fait'); return; }
    if (!existante && entree.km != null && compteur != null && entree.km < compteur - 20000) { toast('Ce kilométrage paraît trop bas'); return; }
    if (existante) {
      if (cle(entree) !== cle(existante)) S.faire({ op: 'modif', cle: cle(existante), entree });
      toast('Ligne modifiée');
      retour('#/historique');
    } else {
      S.faire({ op: 'ajout', entree });
      toast(`${TYPES[ty].nom} noté`);
      retour('#/');
    }
  });
  app.querySelector('[data-action=supprimer]')?.addEventListener('click', () => {
    if (!confirm('Supprimer cette ligne du carnet ?')) return;
    S.faire({ op: 'suppr', cle: cle(existante) }); toast('Ligne supprimée'); retour('#/historique');
  });
}

function modifier(arg) {
  let c = ''; try { c = decodeURIComponent(arg ?? ''); } catch { /* adresse abîmée */ }
  const e = S.toutes().find(x => cle(x) === c);
  if (!e) { toast('Cette ligne n\'existe plus'); remplacer('#/historique'); return; }
  noter(null, e);
}

/* ---------- historique ---------- */

// Filtres : « Tout », puis les catégories qui ont des lignes (dans l'ordre de CATEGORIES).
let filtre = 'tout';
function historique() {
  const T = S.entrees(), presentes = new Set(T.map(e => TYPES[e.type].categorie));
  const filtres = [['tout', 'Tout'], ...Object.entries(CATEGORIES).filter(([c]) => presentes.has(c))];
  if (!presentes.has(filtre)) filtre = 'tout';
  const E = T.map((e, i) => [e, i]).sort((a, b) => b[0].date.localeCompare(a[0].date) || b[1] - a[1]).map(([e]) => e).filter(e => filtre === 'tout' || TYPES[e.type].categorie === filtre);
  let mois = '', jalon = false;
  const moto = S.moto(), achat = moto.achat;
  const lignes = E.map(e => {
    const m = e.date.slice(0, 7), mois0 = mois, titre = m !== mois ? `<h2 class="mois">${h(moisNom(m))}</h2>` : ''; mois = m;
    // Au passage de l'achat : un repère, puis les lignes des propriétaires précédents.
    const ancien = avantAchat(e, moto), repere = ancien && !jalon ? `<p class="jalon">${ICONES.cle}<span>Achetée le ${h(dateLongue(achat))}. En dessous : les propriétaires précédents (pas dans tes coûts).</span></p>` : '';
    if (ancien) jalon = true;
    const libre = TYPES[e.type].libre; // la note dit ce qui a été fait : elle sert de titre, la catégorie passe dans le détail
    const detail = [libre ? CATEGORIES[e.type] : null, km(e.km), e.litres != null ? nb(e.litres, 2) + ' L' : null, e.prix != null ? euros(e.prix) : null, libre ? null : e.note || null].filter(Boolean).join(', ');
    return `${titre ? (mois0 ? '</section>' : '') + titre + '<section class="groupe">' : ''}${repere}<div class="entree${ancien ? ' ancien' : ''}"><a class="toucher" href="#/modifier/${encodeURIComponent(cle(e))}"><span class="jour">${h(jourCourt(e.date))}</span><span class="texte"><span class="nom">${h(libelle(e))}${e.garage ? '<span class="tampon">Garage</span>' : ''}${e.facture ? `<span class="a-facture" title="Facture">${ICONES.facture}<span class="cache">facture</span></span>` : ''}</span><span class="detail">${h(detail || 'Toucher pour modifier')}</span>${ancien ? '<span class="detail proprio">Propriétaire précédent</span>' : ''}</span></a>
      <button class="bouton-icone" data-suppr="${h(cle(e))}" aria-label="Supprimer la ligne du ${h(jourCourt(e.date))}">${ICONES.suppr}</button></div>`;
  }).join('');
  app.innerHTML = `${titreOnglet('Historique')}
    <div class="puces" role="group" aria-label="Filtrer">${filtres.map(([k, nom]) => `<button class="puce${k === filtre ? ' active' : ''}" data-filtre="${k}" aria-pressed="${k === filtre}">${nom}</button>`).join('')}</div>
    ${lignes ? lignes + '</section><p class="aide">Touche une ligne pour la modifier.</p><a class="secondaire" href="#/fiche">Carnet d\'entretien pour un acheteur (PDF)</a>' : '<p class="vide">Rien de noté pour l\'instant.</p>'}
    ${ligneSync()}`;
}

/* ---------- bilan ---------- */

let par = 'mois';
// Moyenne par mois : « tout compris » ou seulement « carburant et assurance » (le choix est retenu sur le téléphone).
let moyenne = localStorage.getItem('cm.moyenne') === 'base' ? 'base' : 'tout';
function carteMoyenne(T, m, jour) {
  const c = coutMoyenMois(T, m, jour);
  if (!c || !c.tout) return '';
  const postes = moyenne === 'tout' ? POSTES : POSTES.filter(([k]) => k === 'carburant' || k === 'assurance');
  const max = Math.max(...postes.map(([k]) => c[k]), 0.01);
  const duree = c.mois < 1.05 ? 'un mois' : `${fixe(c.mois, 1).replace(/,0$/, '')} mois`;
  return `<section class="carte moyenne" aria-label="Par mois en moyenne">
    <h2>Par mois en moyenne</h2>
    <div class="segments" role="group" aria-label="Ce qui est compté"><button data-moyenne="tout" aria-pressed="${moyenne === 'tout'}">Tout compris</button><button data-moyenne="base" aria-pressed="${moyenne === 'base'}">Carburant et assurance</button></div>
    <p class="cout-total"><strong>${euros(c[moyenne], 0)}</strong><span>par mois</span></p>
    <ul class="postes">${postes.filter(([k]) => c[k] > 0).map(([k, nom]) => `<li><span class="nom">${nom}</span><span class="montant">${euros(c[k], 0)}</span><span class="barre"><i style="width:${Math.max(2, Math.round(c[k] / max * 100))}%"></i></span></li>`).join('')}</ul>
    <p class="detail">${m.achat ? `Depuis l'achat le ${h(dateLongue(c.debut))}` : `Depuis le ${h(dateLongue(c.debut))}`}, sur ${duree}.${moyenne === 'base' ? ' Sans les entretiens ni les autres frais.' : ''}</p>
  </section>`;
}
// « 42,1 L » si tous les pleins ont leurs litres ; sinon on dit combien sont notés et ce qui est estimé.
function litresDetail(b) {
  const notes = `${nb(b.litresNotes, 1)} L notés sur ${b.pleinsAvecLitres} plein${b.pleinsAvecLitres > 1 ? 's' : ''}`;
  if (b.pleinsAvecLitres === b.pleins) return `${nb(b.litres, 1)} L`;
  // La précision passe sur sa propre ligne, en pleine largeur (sinon elle écrase la colonne des intitulés).
  if (b.estime) return `≈ ${nb(b.litres, 1)} L</dd><dd class="sous">${b.pleinsAvecLitres ? notes + ', le reste' : 'tout'} estimé d'après le prix`;
  return b.pleinsAvecLitres ? notes : '–';
}
// Ce que coûte la moto dans une période : total, par km, et chaque poste (barre à la part du total).
const POSTES = [['carburant', 'Carburant'], ['entretiens', 'Entretiens'], ['assurance', 'Assurance'], ['frais', 'Autres frais']];
function blocCouts(c) {
  const max = Math.max(...POSTES.map(([k]) => c[k]), 0.01);
  return `<p class="cout-total"><strong>${euros(c.total, 0)}</strong>${c.parKm ? `<span>soit ${euros(c.parKm)} par km</span>` : ''}</p>
    <ul class="postes">${POSTES.filter(([k]) => c[k] > 0).map(([k, nom]) => `<li><span class="nom">${nom}</span><span class="montant">${euros(c[k], 0)}</span><span class="barre"><i style="width:${Math.max(2, Math.round(c[k] / max * 100))}%"></i></span></li>`).join('')}</ul>`;
}

function bilan() {
  const T = S.entrees(), m = S.moto(), jour = aujourdhui(), P = periodes(T, m, par, jour);
  const E = T.filter(e => !avantAchat(e, m)); // les lignes des propriétaires précédents ne sont pas dans le bilan
  const entretiens = p => [
    ...ENTRETIENS.map(t => [TYPES[t].nom.toLowerCase(), E.filter(e => e.type === t && e.date.startsWith(p)).length]),
    ...LIBRES.filter(t => t !== 'frais').map(t => [CATEGORIES[t].toLowerCase(), E.filter(e => e.type === t && e.date.startsWith(p)).length]),
  ].filter(([, n]) => n).map(([nom, n]) => `${nom}${n > 1 ? ` (${n})` : ''}`).join(', ');
  const carte = p => {
    const c = couts(T, m, p, jour), b = bilanCarburant(E, d => d.startsWith(p));
    if (!c.total && !b.pleins && !entretiens(p)) return '';
    return `<section class="carte periode-bilan">
    <h2>${h(par === 'mois' ? moisNom(p) : p)}</h2>
    ${c.total ? blocCouts(c) : ''}
    ${b.pleins ? `<h3>Détail du carburant</h3><dl>
      <dt>Pleins</dt><dd>${b.pleins}</dd>
      <dt>Litres</dt><dd>${litresDetail(b)}</dd>
      <dt>Distance</dt><dd>${b.km ? nb(b.km) + ' km' : '–'}</dd>
      <dt>Consommation</dt><dd>${b.conso ? (b.estime ? '≈ ' : '') + fixe(b.conso, 1) + ' L/100 km' : '–'}</dd>
      <dt>Carburant aux 100 km</dt><dd>${b.cout100 ? euros(b.cout100) : '–'}</dd>
      <dt>Prix moyen du litre</dt><dd>${b.prixLitre ? euros(b.prixLitre, 3) : '–'}</dd>
    </dl>` : ''}
    ${entretiens(p) ? `<p class="detail">Entretiens : ${h(entretiens(p))}</p>` : ''}
  </section>`;
  };
  const cartes = P.map(carte).join('');
  app.innerHTML = `${titreOnglet('Bilan')}
    ${carteMoyenne(T, m, jour)}
    <div class="segments" role="group" aria-label="Période"><button data-par="mois" aria-pressed="${par === 'mois'}">Par mois</button><button data-par="annee" aria-pressed="${par === 'annee'}">Par année</button></div>
    ${cartes || '<p class="vide">Le bilan apparaît après la première saisie.</p>'}
    <p class="aide">Le coût compte les prix notés (pleins, entretiens, autres frais) et l'assurance du profil de la moto, répartie jour par jour${m.assurances?.length ? '' : ` (<a href="#/moto/${encodeURIComponent(m.id)}">ajoute-la dans le profil</a>)`}. La consommation se calcule d'un plein à l'autre (réservoir rempli à chaque fois). « ≈ » : des pleins sans litres notés, estimés d'après leur prix et le prix moyen du litre.</p>`;
}

/* ---------- réglages ---------- */

function reglages() {
  const c = S.config(), R = S.reglages(), e = S.etatSync;
  const intervalle = t => `<fieldset class="intervalle"><legend>${h(TYPES[t].long)}</legend>
    <label>Tous les<input name="${t}-jours" inputmode="numeric" value="${R[t].jours ?? ''}"> jours</label>
    <label>ou<input name="${t}-km" inputmode="numeric" value="${R[t].km ?? ''}" placeholder="–"> km</label></fieldset>`;
  app.innerHTML = `${titreOnglet('Réglages')}
    <form class="formulaire" id="connexion">
      <h2>Connexion GitHub</h2>
      <p class="aide">Le carnet est le fichier <strong>carnet.csv</strong> de ton dépôt privé. Il faut un jeton « fine-grained » limité à ce dépôt, avec Contents : Read and write.</p>
      <label>Dépôt<input name="depot" value="${h(c.depot)}" autocapitalize="off" spellcheck="false"></label>
      <label>Jeton<input name="jeton" type="password" value="${h(c.jeton)}" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></label>
      <button class="principal" type="submit">Enregistrer et tester</button>
      <p class="aide" id="resultat">${e.erreur ? h(e.erreur) : e.derniere ? 'Dernier envoi : ' + new Date(e.derniere).toLocaleString('fr-FR') : ''}</p>
    </form>
    <form class="formulaire" id="factures">
      <h2>Factures</h2>
      <p class="aide">Les factures restent sur ton NAS. Indique l'adresse du dossier qui les contient (de préférence en https) : le bouton « Ouvrir la facture » d'une ligne l'ouvre quand le NAS répond, sinon il te donne le nom du fichier. Cette adresse reste sur ce téléphone.</p>
      <label>Dossier des factures<input name="dossier" type="url" inputmode="url" value="${h(S.dossierFactures())}" autocapitalize="off" spellcheck="false" placeholder="https://mon-nas.local:5006/Factures/"></label>
      <button class="secondaire" type="submit">Enregistrer l'adresse</button>
    </form>
    <form class="formulaire" id="intervalles">
      <h2>Rappels</h2>
      ${ENTRETIENS.map(intervalle).join('')}
      <button class="secondaire" type="submit">Enregistrer les rappels</button>
    </form>
    <div class="section-titre"><h2>Motos et données</h2></div>
    <section class="groupe">
      <a class="rangee" href="#/motos">Mes motos${ICONES.chevron}</a>
      <a class="rangee" href="#/fiche">Carnet d'entretien pour un acheteur (PDF)${ICONES.chevron}</a>
      <a class="rangee" href="#/importer">Importer un historique${ICONES.chevron}</a>
      <button class="rangee action" data-action="exporter">Télécharger le carnet (CSV)</button>
      ${S.configure() ? `<a class="rangee action" href="https://github.com/${h(c.depot)}/blob/HEAD/${S.FICHIER}" target="_blank" rel="noopener">Voir le fichier sur GitHub</a>` : ''}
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
  $('#factures').addEventListener('submit', ev => {
    ev.preventDefault();
    S.setDossierFactures(ev.target.dossier.value.trim()); toast('Adresse des factures enregistrée');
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
  app.innerHTML = `${entete('Importer un historique', '#/reglages')}
    <div class="formulaire">
      <p class="aide">Un fichier CSV (exporté d'Excel, de Google Sheets ou d'une autre app), ou des lignes collées. Colonnes reconnues par leur nom : date, km (ou kilométrage), litres, prix (ou montant), et facultatif : type, note. Sans colonne « type », ce sont des pleins.</p>
      <label>Fichier<input type="file" accept=".csv,.txt,text/csv,text/plain" id="fichier"></label>
      <label>Ou colle les lignes<textarea id="colle" rows="7" placeholder="Date;Km;Litres;Prix&#10;05/12/2026;10250;12,5;23,75"></textarea></label>
      <div id="apercu"></div>
    </div>`;
  const montrer = texte => {
    lu = lireHistorique(texte);
    const ex = lu.entrees.slice(0, 5).map(e => `<li>${h(e.date)}, ${h(TYPES[e.type].nom.toLowerCase())} : ${[km(e.km), e.litres != null ? nb(e.litres, 2) + ' L' : null, e.prix != null ? euros(e.prix) : null].filter(Boolean).join(', ')}</li>`).join('');
    $('#apercu').innerHTML = lu.entrees.length
      ? `<p><strong>${lu.entrees.length} lignes reconnues</strong>${lu.ignorees ? `, ${lu.ignorees} ignorées` : ''} (colonnes : ${h(lu.colonnes.join(', '))})</p><ul class="exemples">${ex}</ul><button class="principal" data-action="importer">Ajouter au carnet</button>`
      : texte.trim() ? '<p class="alerte">Aucune ligne reconnue : il faut au moins une date et un kilométrage, des litres ou un prix.</p>' : '';
  };
  $('#fichier').addEventListener('change', async ev => { const f = ev.target.files[0]; if (f) montrer(await f.text()); });
  $('#colle').addEventListener('input', ev => montrer(ev.target.value));
}

/* ---------- motos ---------- */

function motos() {
  const M = S.motos(), active = S.moto().id, T = S.toutes();
  app.innerHTML = `${entete('Mes motos')}
    <section class="groupe">${M.map(m => {
      const n = T.filter(e => (e.moto || M[0].id) === m.id).length, details = [m.modele, m.annee, m.immat].filter(Boolean).join(', ');
      return `<div class="moto${m.id === active ? ' active' : ''}">
        <button class="texte" data-moto="${h(m.id)}" aria-pressed="${m.id === active}">${ICONES.coche}<span><span class="nom">${h(m.nom)}</span><span class="detail">${h(details || `${n} ligne${n > 1 ? 's' : ''}`)}</span></span></button>
        <a class="bouton-icone" href="#/moto/${encodeURIComponent(m.id)}" aria-label="Modifier ${h(m.nom)}">${ICONES.modifier}</a>
      </div>`;
    }).join('')}</section>
    <section class="groupe" style="margin-top:12px"><a class="rangee action" href="#/moto/nouvelle">${ICONES.plus}Ajouter une moto</a></section>
    <p class="aide">Touche une moto pour l'afficher : l'accueil, les saisies, l'historique, le bilan et le carnet pour un acheteur sont ceux de cette moto.</p>
    ${ligneSync()}`;
}

function profilMoto(arg) {
  const M = S.motos(), nouvelle = arg === 'nouvelle';
  let id = ''; try { id = decodeURIComponent(arg ?? ''); } catch { /* adresse abîmée */ }
  const m = nouvelle ? {} : M.find(x => x.id === id);
  if (!m) { remplacer('#/motos'); return; }
  const n = nouvelle ? 0 : S.toutes().filter(e => (e.moto || M[0].id) === m.id).length;
  const champ = (nom, label, aide = '', attrs = '') => `<label><span>${label}${aide ? ` <span class="facultatif">${aide}</span>` : ''}</span><input name="${nom}" value="${h(m[nom] ?? '')}" ${attrs}></label>`;
  app.innerHTML = `${entete(nouvelle ? 'Nouvelle moto' : m.nom, '#/motos')}
    <form class="formulaire" autocomplete="off">
      ${nouvelle ? '' : `<div class="photo-moto"><img src="${h(S.photo(m.id) ?? 'icons/moto-defaut.jpg')}" alt=""><label class="secondaire">${S.photo(m.id) ? 'Changer la photo' : 'Ajouter une photo'}<input type="file" accept="image/*" name="photo" hidden></label></div>`}
      ${champ('nom', 'Nom', '', 'required maxlength="40" placeholder="ex. La MT, Ma Ducati"')}
      ${champ('modele', 'Marque et modèle', '(pour le carnet d\'un acheteur)', 'maxlength="60" placeholder="ex. Yamaha MT-07"')}
      ${champ('annee', 'Année', '', 'inputmode="numeric" maxlength="4" placeholder="ex. 2019"')}
      ${champ('immat', 'Immatriculation', '(facultatif)', 'maxlength="20" autocapitalize="characters" placeholder="AB-123-CD"')}
      ${champ('vin', 'Numéro de série (VIN)', '(facultatif)', 'maxlength="20" autocapitalize="characters" spellcheck="false"')}
      ${champ('achat', "Date d'achat", '(ce qui est avant ne compte pas dans tes coûts)', `type="date" max="${aujourdhui()}"`)}
      <fieldset class="assurance"><legend>Assurance <span class="facultatif">(pour le coût de la moto)</span></legend>
        <div class="tarifs">${(m.assurances?.length ? m.assurances : [{}]).map(ligneTarif).join('')}</div>
        <button class="lien" type="button" data-action="tarif">Le prix a changé : ajouter un tarif</button>
      </fieldset>
      <button class="principal" type="submit">${nouvelle ? 'Ajouter la moto' : 'Enregistrer'}</button>
      ${!nouvelle && M.length > 1 ? (n ? `<p class="aide">Pour supprimer cette moto, supprime d'abord ses ${n} lignes de l'historique.</p>` : '<button class="secondaire" type="button" data-action="suppr-moto">Supprimer cette moto</button>') : ''}
    </form>
    ${ligneSync()}`;
  const f = $('form');
  if (nouvelle) setTimeout(() => f.nom.focus(), 50);
  f.querySelector('[data-action=tarif]').addEventListener('click', () => f.querySelector('.tarifs').insertAdjacentHTML('beforeend', ligneTarif({})));
  f.addEventListener('click', ev => { const x = ev.target.closest('[data-action=retirer-tarif]'); if (x) x.closest('.tarif').remove(); });
  f.photo?.addEventListener('change', async () => {
    const fichier = f.photo.files[0];
    if (!fichier) return;
    try {
      const src = await reduire(fichier);
      f.querySelector('.photo-moto img').src = src;
      toast('Photo enregistrée');
      if (!(await S.envoyerPhoto(m.id, src)) && S.configure()) toast('Photo gardée sur ce téléphone');
    } catch (err) { toast('Photo non envoyée : ' + err.message); }
  });
  f.addEventListener('submit', ev => {
    ev.preventDefault();
    const val = k => f[k].value.trim();
    const moto = { id: nouvelle ? nouvelId(val('nom'), M) : m.id, nom: val('nom') || 'Ma moto' };
    for (const k of ['modele', 'annee', 'immat', 'vin', 'achat']) moto[k] = val(k);
    moto.assurances = [...f.querySelectorAll('.tarif')].map(t => ({ montant: lireNombre(t.querySelector('[name=montant]').value), par: t.querySelector('[name=par]').value, depuis: t.querySelector('[name=depuis]').value }))
      .filter(t => t.montant > 0 && t.depuis).sort((a, b) => a.depuis.localeCompare(b.depuis));
    S.faire({ op: 'moto', moto });
    if (nouvelle) S.setMoto(moto.id);
    toast(nouvelle ? `${moto.nom} ajoutée et affichée` : 'Moto enregistrée');
    retour('#/motos');
  });
  app.querySelector('[data-action=suppr-moto]')?.addEventListener('click', () => {
    if (!confirm(`Supprimer la moto « ${m.nom} » ?`)) return;
    S.faire({ op: 'moto-suppr', id: m.id }); toast('Moto supprimée'); retour('#/motos');
  });
}

// Un tarif d'assurance : montant, par mois ou par an, depuis quelle date.
const ligneTarif = t => `<div class="tarif">
  <label>Montant (€)<input name="montant" inputmode="decimal" value="${t.montant != null ? h(String(t.montant).replace('.', ',')) : ''}" placeholder="ex. 35"></label>
  <label>par<select name="par"><option value="mois"${t.par !== 'an' ? ' selected' : ''}>mois</option><option value="an"${t.par === 'an' ? ' selected' : ''}>an</option></select></label>
  <label>depuis le<input name="depuis" type="date" value="${h(t.depuis ?? '')}"></label>
  <button class="bouton-icone" type="button" data-action="retirer-tarif" aria-label="Retirer ce tarif">${ICONES.suppr}</button>
</div>`;

/** Une photo choisie, réduite à 1000 px de côté au plus, en JPEG (adresse data:). */
async function reduire(fichier) {
  const img = await createImageBitmap(fichier);
  const k = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

/* ---------- carnet pour un acheteur ---------- */

const optionsFiche = { pleins: true, prix: false, notes: true };
/**
 * Ce que dit le carnet pour un acheteur : le même contenu pour l'aperçu à l'écran et pour le PDF (js/pdf.js).
 * Les entretiens du plus récent au plus ancien, les lignes des propriétaires précédents après un repère.
 */
function modeleFiche() {
  const m = S.moto(), E = S.entrees(), o = optionsFiche;
  const tri = [...E].sort((a, b) => b.date.localeCompare(a.date)), entretiens = tri.filter(estEntretien);
  const dateCourte = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR');
  const compteur = dernierKm(E), debut = tri.at(-1)?.date;
  const releve = relevesKm(E).at(-1);
  const bc = bilanCarburant(E);
  // Derniers entretiens : pour un autre entretien, ce qui a été fait (sans la précision entre parenthèses de la fin).
  const dernieres = [...ENTRETIENS, ...LIBRES.filter(t => t !== 'autre' && t !== 'frais')].map(t => [t, tri.find(e => e.type === t)]).filter(([, d]) => d); // ici, un nettoyage ne compte pas comme graissage
  const ident = [m.modele || m.nom, m.annee].filter(Boolean).join(' de ');
  const rappel = [m.modele || m.nom, m.immat].filter(Boolean).join(', ');
  return {
    m, o,
    titre: "Carnet d'entretien", ident, rappel,
    titreFichier: `Carnet d'entretien ${rappel}`,
    champs: [
      m.immat && ['Immatriculation', m.immat],
      m.vin && ['N° de série', m.vin],
      compteur != null && ['Kilométrage', `${nb(compteur)} km`],
      debut && ['Suivi depuis', dateLongue(debut)],
      m.achat && ['Propriétaire actuel', `depuis le ${dateLongue(m.achat)}`],
    ].filter(Boolean),
    km: compteur, kmDate: releve ? `relevé le ${dateLongue(releve.date)}` : '',
    dernieres: dernieres.map(([t, d]) => ({
      titre: TYPES[t].libre ? CATEGORIES[t] : TYPES[t].long,
      quoi: TYPES[t].libre ? libelle(d).replace(/\s*\([^)]*\)\s*$/, '') : '',
      detail: `${dateLongue(d.date)}${d.km != null ? ` à ${nb(d.km)} km` : ''}${d.garage ? ', au garage' : ''}`,
    })),
    entretiens: {
      prix: o.prix,
      jalon: m.achat ? `Avant le ${dateLongue(m.achat)} : propriétaires précédents` : '',
      lignes: entretiens.map(e => ({
        date: dateCourte(e.date), km: e.km != null ? nb(e.km) : '',
        titre: TYPES[e.type].libre ? CATEGORIES[e.type] : TYPES[e.type].long,
        detail: TYPES[e.type].libre ? libelle(e) : o.notes ? e.note || '' : '',
        garage: !!e.garage, prix: e.prix != null ? euros(e.prix) : '', ancien: avantAchat(e, m),
      })),
    },
    carburant: o.pleins && bc.pleins ? {
      prix: o.prix,
      resume: `${bc.pleins} plein${bc.pleins > 1 ? 's' : ''}${bc.km ? ` sur ${nb(bc.km)} km suivis` : ''}${bc.conso ? `, consommation moyenne ${bc.estime ? 'environ ' : ''}${fixe(bc.conso, 1)} L/100 km` : ''}${o.prix && bc.cout100 ? `, ${euros(bc.cout100)} aux 100 km` : ''}.`,
      lignes: tri.filter(e => e.type === 'plein').map(e => ({ date: dateCourte(e.date), km: e.km != null ? nb(e.km) : '', litres: e.litres != null ? nb(e.litres, 2) : '', prix: e.prix != null ? euros(e.prix) : '' })),
    } : null,
    pied: `Édité le ${dateLongue(aujourdhui())}, d'après le carnet tenu par le propriétaire.`,
  };
}

function fiche() {
  const d = modeleFiche(), { m, o } = d, E = d.entretiens;
  const ligne = e => `<tr><td>${h(e.date)}</td><td class="nombre">${h(e.km)}</td><td><strong>${h(e.titre)}</strong>${e.garage ? ' <span class="tampon">Garage</span>' : ''}${e.detail ? `<br><small>${h(e.detail)}</small>` : ''}</td>${E.prix ? `<td class="nombre">${h(e.prix)}</td>` : ''}</tr>`;
  const partage = !!navigator.canShare?.({ files: [new File([''], 'carnet.pdf', { type: 'application/pdf' })] });
  app.innerHTML = `${entete('Carnet pour un acheteur')}
    <div class="groupe options-fiche">
      <label><input type="checkbox" data-option="pleins"${o.pleins ? ' checked' : ''}> Pleins et consommation</label>
      <label><input type="checkbox" data-option="prix"${o.prix ? ' checked' : ''}> Prix payés</label>
      <label><input type="checkbox" data-option="notes"${o.notes ? ' checked' : ''}> Notes</label>
    </div>
    ${partage ? '<button class="principal" data-action="pdf-partager">Partager le PDF</button>' : ''}
    <button class="${partage ? 'secondaire' : 'principal'}" data-action="pdf-telecharger">Télécharger le PDF</button>
    <p class="aide">Un PDF au format A4, prêt à envoyer à l'acheteur. En dessous, un aperçu de ce qu'il contient.${!m.modele ? ` Ajoute le modèle et l'immatriculation dans <a href="#/moto/${encodeURIComponent(m.id)}">le profil de la moto</a>.` : ''}</p>
    <article class="feuille" aria-label="Aperçu du carnet">
      ${S.photo(m.id) ? `<img class="photo-fiche" src="${h(S.photo(m.id))}" alt="">` : ''}
      <h1>${h(d.titre)}</h1>
      <p class="sous-titre">${h(d.ident)}</p>
      <dl class="identite">${d.champs.map(([n, v]) => `<dt>${h(n)}</dt><dd>${h(v)}${n === 'Kilométrage' && d.kmDate ? ` (${h(d.kmDate)})` : ''}</dd>`).join('')}</dl>
      ${d.dernieres.length ? `<h2>Derniers entretiens</h2><ul class="dernieres">${d.dernieres.map(x => `<li><strong>${h(x.titre)}</strong>${x.quoi ? ` (${h(x.quoi)})` : ''} : ${h(x.detail)}</li>`).join('')}</ul>` : ''}
      <h2>Entretiens (${E.lignes.length})</h2>
      ${E.lignes.length ? `<table><thead><tr><th>Date</th><th class="nombre">Km</th><th>Opération</th>${E.prix ? '<th class="nombre">Prix</th>' : ''}</tr></thead><tbody>${E.lignes.map((e, i) => (e.ancien && E.jalon && !(i && E.lignes[i - 1].ancien) ? `<tr class="jalon"><td colspan="${E.prix ? 4 : 3}">${h(E.jalon)}</td></tr>` : '') + ligne(e)).join('')}</tbody></table>` : '<p>Aucun entretien noté.</p>'}
      ${d.carburant ? `<h2>Carburant</h2><p>${h(d.carburant.resume)}</p>
        <table><thead><tr><th>Date</th><th class="nombre">Km</th><th class="nombre">Litres</th>${d.carburant.prix ? '<th class="nombre">Prix</th>' : ''}</tr></thead><tbody>${d.carburant.lignes.map(e => `<tr><td>${h(e.date)}</td><td class="nombre">${h(e.km)}</td><td class="nombre">${h(e.litres)}</td>${d.carburant.prix ? `<td class="nombre">${h(e.prix)}</td>` : ''}</tr>`).join('')}</tbody></table>` : ''}
      <p class="pied">${h(d.pied)}</p>
    </article>`;
  for (const c of app.querySelectorAll('[data-option]')) c.addEventListener('change', () => { o[c.dataset.option] = c.checked; const y = scrollY; fiche(); window.scrollTo(0, y); });
}

/** Fabrique le PDF du carnet (polices chargées à la demande, gardées par le service worker pour le hors ligne). */
async function fabriquerPdf() {
  const d = modeleFiche();
  const [{ creerPdf }, ...polices] = await Promise.all([import('./pdf.js'),
    ...['barlowcondensed-semibold', 'barlow-regular', 'barlow-italic', 'barlow-semibold'].map(n => fetch(`fonts/${n}.ttf`).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }))]);
  const src = S.photo(d.m.id);
  const photo = src?.startsWith('data:image/jpeg;base64,') ? Uint8Array.from(atob(src.slice(23)), c => c.charCodeAt(0)) : null;
  const octets = await creerPdf({ ...d, photo }, { titre: polices[0], texte: polices[1], italique: polices[2], gras: polices[3] });
  const nom = `${d.titreFichier.replace(/[\\/:*?"<>|]/g, '')}.pdf`;
  return new File([octets], nom, { type: 'application/pdf' });
}
async function pdf(partager, bouton) {
  bouton.disabled = true;
  try {
    const fichier = await fabriquerPdf();
    if (partager) {
      try { await navigator.share({ files: [fichier], title: fichier.name.replace(/\.pdf$/, '') }); } catch (e) { if (e.name !== 'AbortError') throw e; }
      return;
    }
    const url = URL.createObjectURL(fichier);
    Object.assign(document.createElement('a'), { href: url, download: fichier.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast('PDF téléchargé');
  } catch (e) {
    console.error(e);
    toast("Le PDF n'a pas pu être créé");
  } finally { bouton.disabled = false; }
}

/* ---------- factures (sur le NAS) ---------- */

/**
 * Ouvre la facture si le NAS répond (on frappe à la porte du dossier, 4 s au plus) ; sinon (pas chez soi, NAS éteint,
 * adresse en http refusée par le navigateur) : une fenêtre avec le nom du fichier, pour aller la chercher soi-même.
 */
async function ouvrirFacture(nom) {
  const dossier = S.dossierFactures();
  let adresse = null;
  try { adresse = dossier ? adresseFacture(dossier, nom) : null; } catch { /* adresse mal écrite */ }
  if (adresse) {
    try {
      await fetch(dossier, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(4000) });
      const w = window.open(adresse, '_blank'); // dans un nouvel onglet ; l'app reste ouverte derrière
      if (w) { w.opener = null; return; }
      location.href = adresse; return; // ouverture refusée : dans la même fenêtre
    } catch { /* pas d'accès */ }
  }
  const d = document.createElement('dialog');
  d.className = 'feuille-facture';
  d.innerHTML = `<h2>${adresse ? 'Pas d\'accès au NAS' : 'Dossier des factures non réglé'}</h2>
    <p>${adresse ? 'Le NAS ne répond pas d\'ici. Va chercher la facture toi-même :' : 'Indique l\'adresse du dossier des factures dans les Réglages. La facture s\'appelle :'}</p>
    <p class="nom-facture">${h(nom)}</p>
    <div class="boutons">
      <button class="secondaire" data-copier>Copier le nom</button>
      ${adresse ? `<a class="secondaire" href="${h(adresse)}" target="_blank" rel="noopener">Essayer quand même</a>` : '<a class="secondaire" href="#/reglages">Aller aux réglages</a>'}
      <button class="principal" data-fermer>Fermer</button>
    </div>`;
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', async ev => {
    if (ev.target === d || ev.target.closest('[data-fermer], a')) d.close();
    else if (ev.target.closest('[data-copier]')) { try { await navigator.clipboard.writeText(nom); toast('Nom copié'); } catch { toast('Copie impossible'); } }
  });
  d.showModal();
}

/* ---------- actions communes ---------- */

app.addEventListener('click', ev => {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.retour) retour(b.dataset.retour);
  else if (b.dataset.facture) ouvrirFacture(b.dataset.facture);
  else if (b.dataset.action === 'sync') S.synchroniser();
  else if (b.dataset.filtre) {
    // L'écran est redessiné : la rangée des filtres garde sa position (sinon elle repart tout à gauche).
    const x = b.closest('.puces')?.scrollLeft ?? 0;
    filtre = b.dataset.filtre; historique();
    const puces = app.querySelector('.puces');
    if (puces) { puces.scrollLeft = x; puces.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  else if (b.dataset.moto) { S.setMoto(b.dataset.moto); toast(`${S.moto().nom} affichée`); retour('#/'); }
  else if (b.dataset.action === 'pdf-partager' || b.dataset.action === 'pdf-telecharger') pdf(b.dataset.action === 'pdf-partager', b);
  else if (b.dataset.par) { par = b.dataset.par; bilan(); }
  else if (b.dataset.moyenne) { moyenne = b.dataset.moyenne; localStorage.setItem('cm.moyenne', moyenne); bilan(); }
  else if (b.dataset.suppr && confirm('Supprimer cette ligne du carnet ?')) { S.faire({ op: 'suppr', cle: b.dataset.suppr }); toast('Ligne supprimée'); }
  else if (b.dataset.action === 'importer' && lu?.entrees.length) { const m = motoPourEcrire(S.moto().id, S.motos()); S.faire({ op: 'import', entrees: lu.entrees.map(e => (m ? { ...e, moto: m } : e)) }); toast(`${lu.entrees.length} lignes ajoutées`); lu = null; remplacer('#/historique'); }
  else if (b.dataset.action === 'exporter') {
    const url = URL.createObjectURL(new Blob(['\uFEFF' + ecrireCarnet(S.toutes())], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `carnet-moto-${aujourdhui()}.csv` });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
});

/* ---------- onglets ---------- */

// Barre d'onglets (en bas ; à gauche sur grand écran). Cachée pendant une saisie (formulaires).
const ONGLETS = [['', 'Moto', 'moto'], ['historique', 'Historique', 'historique'], ['bilan', 'Bilan', 'bilan'], ['reglages', 'Réglages', 'reglages']];
const HAUT = ONGLETS.map(([e]) => e);
const SOUS = { motos: 'reglages', fiche: 'historique' }; // écrans montrés sous un onglet
const barre = document.createElement('nav');
barre.className = 'onglets'; barre.setAttribute('aria-label', 'Écrans');
barre.innerHTML = ONGLETS.map(([e, nom, ic]) => `<a href="#/${e}">${ICONES[ic]}<span>${nom}</span></a>`).join('');
document.body.append(barre);
function majOnglets() {
  const actif = HAUT.includes(ecran) ? ecran : SOUS[ecran];
  const visible = actif != null;
  barre.hidden = !visible; document.body.classList.toggle('a-onglets', visible);
  for (const a of barre.querySelectorAll('a')) { if (a.getAttribute('href') === `#/${actif}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
}
// Changer d'onglet ne fait pas une pile d'écrans : le bouton retour du téléphone ramène à l'accueil.
barre.addEventListener('click', ev => {
  const a = ev.target.closest('a');
  if (!a || ev.button || ev.ctrlKey || ev.metaKey) return;
  ev.preventDefault();
  const adresse = a.getAttribute('href'), cible = adresse.slice(2);
  if (cible === ecran) { window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
  if (cible === '') { if (HAUT.includes(ecran) && profondeur() > 0) history.back(); else remplacer('#/'); return; }
  if (HAUT.includes(ecran) && ecran !== '') { remplacer(adresse); return; }
  history.pushState(null, '', adresse); route();
});

let dernier = -1; // numéro de l'écran affiché (voir profondeur)
const ECRANS = { '': accueil, historique, bilan, reglages, importer, motos, fiche };
let ecran = '';
let rendu = ''; // l'adresse de l'écran affiché
function route() {
  rendu = location.hash;
  // Un nouvel écran (lien, saisie d'adresse) n'a pas encore de numéro : il vient après celui d'où l'on vient.
  if (history.state?.n == null) history.replaceState({ n: dernier + 1 }, '');
  dernier = profondeur();
  const [nom, arg] = location.hash.replace(/^#\/?/, '').split('/');
  ecran = ['noter', 'modifier', 'moto'].includes(nom) ? nom : nom in ECRANS ? nom : '';
  majOnglets();
  if (ecran === 'noter') noter(arg); else if (ecran === 'modifier') modifier(arg); else if (ecran === 'moto') profilMoto(arg); else ECRANS[ecran]();
  window.scrollTo(0, 0);
}
// Après un envoi ou une relecture : on redessine les écrans de lecture (pas un formulaire en cours de saisie).
S.surChangement(() => {
  if (['', 'historique', 'bilan', 'motos', 'fiche'].includes(ecran)) { const y = scrollY; ECRANS[ecran](); window.scrollTo(0, y); }
  else { const s = document.querySelector('.sync'); if (s) s.outerHTML = ligneSync(); }
});
// Chrome n'ouvre le clavier que si le champ reçoit le curseur pendant le toucher lui-même : un lien vers une saisie
// affiche donc l'écran tout de suite, dans le toucher, au lieu d'attendre l'événement « hashchange » (qui arrive après).
document.addEventListener('click', ev => {
  const a = ev.target.closest('a[href^="#/noter/"]');
  if (!a || ev.defaultPrevented || ev.button || ev.ctrlKey || ev.metaKey) return;
  ev.preventDefault();
  history.pushState(null, '', a.getAttribute('href'));
  route();
});
addEventListener('hashchange', () => { if (location.hash !== rendu) route(); });
addEventListener('online', () => S.synchroniser());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') S.synchroniser(); });
route();
S.synchroniser();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  let recharge = false; const avait = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recharge && avait) { recharge = true; if (!['noter', 'modifier', 'moto'].includes(ecran)) location.reload(); } });
}
