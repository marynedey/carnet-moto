// Le carnet sur le téléphone (copie locale + opérations en attente) et sa synchronisation
// avec les fichiers carnet.csv et motos.json du dépôt privé, via l'API GitHub.
import { GitHub } from './github.js';
import { lireCarnet, ecrireCarnet, appliquer, REGLAGES_DEFAUT, TYPES, lireMotos, ecrireMotos, appliquerMotos, deLaMoto } from './carnet.js';

const lire = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; } };
const ecrire = (cle, v) => localStorage.setItem(cle, JSON.stringify(v));

export const FICHIER = 'carnet.csv';
export const FICHIER_MOTOS = 'motos.json';
export const DEPOT_DEFAUT = 'marynedey/carnet-moto-donnees';

export const config = () => ({ depot: DEPOT_DEFAUT, jeton: '', ...lire('cm.config', {}) });
export const setConfig = c => ecrire('cm.config', c);
export const configure = () => Boolean(config().jeton && config().depot);
export const reglages = () => { const r = lire('cm.reglages', {}); return Object.fromEntries(Object.entries(REGLAGES_DEFAUT).map(([k, v]) => [k, { ...v, ...r[k] }])); };
export const setReglages = r => ecrire('cm.reglages', r);
/** Adresse du dossier des factures sur le NAS (gardée sur ce téléphone seulement, comme le jeton). */
export const dossierFactures = () => lire('cm.factures', '');
export const setDossierFactures = d => ecrire('cm.factures', d);

const copie = () => lire('cm.carnet', { texte: '', sha: null });
export const attente = () => [...lire('cm.attente', []), ...lire('cm.attente.motos', [])];

/** Les profils de moto (au moins un) et celle qu'on regarde. */
export const motos = () => appliquerMotos(lireMotos(lire('cm.motos', { texte: '' }).texte), lire('cm.attente.motos', []));
export const moto = () => { const l = motos(), id = lire('cm.moto', null); return l.find(m => m.id === id) ?? l[0]; };
export const setMoto = id => ecrire('cm.moto', id);

/** Toutes les lignes telles qu'on les voit : le fichier connu + ce qui n'est pas encore envoyé. */
export const toutes = () => appliquer(lireCarnet(copie().texte), lire('cm.attente', []));
/** Les lignes de la moto qu'on regarde. */
export const entrees = () => deLaMoto(toutes(), moto().id, motos());

let ecoute = () => {};
export const surChangement = f => { ecoute = f; };
export const etatSync = { enCours: false, erreur: null, derniere: lire('cm.derniereSync', null) };

/** Ajoute une opération (ajout, suppression, modification, import), puis tente l'envoi. */
export function faire(op) {
  const cleAttente = op.op.startsWith('moto') ? 'cm.attente.motos' : 'cm.attente';
  ecrire(cleAttente, [...lire(cleAttente, []), op]);
  ecoute();
  return synchroniser();
}

const message = ops => {
  if (ops.length > 1) return `Carnet : ${ops.length} modifications`;
  const o = ops[0];
  if (o.op === 'ajout') return `${TYPES[o.entree.type].titre} du ${o.entree.date}`;
  if (o.op === 'import') return `Import de ${o.entrees.length} lignes`;
  if (o.op === 'modif') return `Ligne du ${o.entree.date} modifiée`;
  if (o.op === 'moto') return `Moto : ${o.moto.nom}`;
  if (o.op === 'moto-suppr') return 'Moto supprimée';
  return 'Ligne supprimée';
};

// Les deux fichiers du dépôt : copie locale, file d'attente, lecture, écriture.
const FICHIERS = [
  { chemin: FICHIER, copie: 'cm.carnet', attente: 'cm.attente', maj: (texte, ops) => ecrireCarnet(appliquer(lireCarnet(texte), ops)) },
  { chemin: FICHIER_MOTOS, copie: 'cm.motos', attente: 'cm.attente.motos', maj: (texte, ops) => ecrireMotos(appliquerMotos(lireMotos(texte), ops)) },
];

/** Relit un fichier du dépôt et y écrit ses opérations en attente (sur conflit : on relit et on rejoue). */
async function envoyer(gh, f) {
  for (let essai = 0; ; essai++) {
    const ops = lire(f.attente, []), distant = await gh.getFile(f.chemin);
    const texte = distant?.text ?? '';
    if (!ops.length) { ecrire(f.copie, { texte, sha: distant?.sha ?? null }); return; }
    const nouveau = f.maj(texte, ops);
    try {
      const sha = nouveau === texte ? distant.sha : await gh.putFile(f.chemin, nouveau, message(ops), distant?.sha);
      ecrire(f.copie, { texte: nouveau, sha });
      ecrire(f.attente, lire(f.attente, []).slice(ops.length)); // ce qui a été ajouté pendant l'envoi reste en attente
      if (!lire(f.attente, []).length) return;
    } catch (e) {
      if ((e.status === 409 || e.status === 422) && essai < 3) continue; // le fichier a changé entre-temps
      throw e;
    }
  }
}

/* Photos des motos : dans le dépôt (photos/<id>.jpg, nommée dans motos.json avec photoMaj), et en copie
   sur le téléphone (cm.photo.<id> : adresse data:, et la photoMaj de cette copie). */
export const photo = id => lire(`cm.photo.${id}`, null)?.src ?? null;

/** Enregistre la photo d'une moto (JPEG en data:) sur le téléphone, puis dans le dépôt. */
export async function envoyerPhoto(id, src) {
  const maj = Date.now();
  ecrire(`cm.photo.${id}`, { src, maj });
  ecoute();
  if (!configure()) return false;
  const gh = new GitHub(config()), chemin = `photos/${id}.jpg`;
  const octets = Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0));
  const avant = await gh.getBase64(chemin);
  await gh.putFile(chemin, octets, `Photo : ${motos().find(m => m.id === id)?.nom ?? id}`, avant?.sha);
  faire({ op: 'moto', moto: { id, photo: chemin, photoMaj: maj } });
  return true;
}

/** Télécharge les photos des motos qui ont changé ailleurs (autre téléphone). */
async function recupererPhotos(gh) {
  for (const m of motos()) {
    if (!m.photo || lire(`cm.photo.${m.id}`, null)?.maj === m.photoMaj) continue;
    const f = await gh.getBase64(m.photo);
    if (f?.b64) { ecrire(`cm.photo.${m.id}`, { src: 'data:image/jpeg;base64,' + f.b64, maj: m.photoMaj }); ecoute(); }
  }
}

let promesse = null;
/** Envoie ce qui attend et relit les fichiers du dépôt. */
export function synchroniser() {
  if (!configure()) return Promise.resolve(false);
  if (promesse) return promesse.then(() => synchroniser());
  promesse = (async () => {
    etatSync.enCours = true; etatSync.erreur = null; ecoute();
    const gh = new GitHub(config());
    try {
      for (const f of FICHIERS) await envoyer(gh, f);
      await recupererPhotos(gh).catch(() => {}); // une photo qui manque n'empêche pas le reste
      etatSync.derniere = Date.now(); ecrire('cm.derniereSync', etatSync.derniere);
      return true;
    } catch (e) {
      etatSync.erreur = e.message;
      return false;
    } finally {
      etatSync.enCours = false; promesse = null; ecoute();
    }
  })();
  return promesse;
}
