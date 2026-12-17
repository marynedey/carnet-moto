// Le carnet sur le téléphone (copie locale + opérations en attente) et sa synchronisation
// avec le fichier carnet.csv du dépôt privé, via l'API GitHub.
import { GitHub } from './github.js';
import { lireCarnet, ecrireCarnet, appliquer, REGLAGES_DEFAUT, TYPES } from './carnet.js';

const lire = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; } };
const ecrire = (cle, v) => localStorage.setItem(cle, JSON.stringify(v));

export const FICHIER = 'carnet.csv';
export const DEPOT_DEFAUT = 'marynedey/carnet-moto-donnees';

export const config = () => ({ depot: DEPOT_DEFAUT, jeton: '', ...lire('cm.config', {}) });
export const setConfig = c => ecrire('cm.config', c);
export const configure = () => Boolean(config().jeton && config().depot);
export const reglages = () => { const r = lire('cm.reglages', {}); return Object.fromEntries(Object.entries(REGLAGES_DEFAUT).map(([k, v]) => [k, { ...v, ...r[k] }])); };
export const setReglages = r => ecrire('cm.reglages', r);

const copie = () => lire('cm.carnet', { texte: '', sha: null });
export const attente = () => lire('cm.attente', []);

/** Les entrées telles qu'on les voit : le fichier connu + ce qui n'est pas encore envoyé. */
export const entrees = () => appliquer(lireCarnet(copie().texte), attente());

let ecoute = () => {};
export const surChangement = f => { ecoute = f; };
export const etatSync = { enCours: false, erreur: null, derniere: lire('cm.derniereSync', null) };

/** Ajoute une opération (ajout, suppression, modification, import), puis tente l'envoi. */
export function faire(op) {
  ecrire('cm.attente', [...attente(), op]);
  ecoute();
  return synchroniser();
}

const message = ops => {
  if (ops.length > 1) return `Carnet : ${ops.length} modifications`;
  const o = ops[0];
  if (o.op === 'ajout') return `${TYPES[o.entree.type].titre} du ${o.entree.date}`;
  if (o.op === 'import') return `Import de ${o.entrees.length} lignes`;
  if (o.op === 'modif') return `Ligne du ${o.entree.date} modifiée`;
  return 'Ligne supprimée';
};

let promesse = null;
/** Relit le fichier du dépôt et y écrit les opérations en attente (sur conflit : on relit et on rejoue). */
export function synchroniser() {
  if (!configure()) return Promise.resolve(false);
  if (promesse) return promesse.then(() => synchroniser());
  promesse = (async () => {
    etatSync.enCours = true; etatSync.erreur = null; ecoute();
    const gh = new GitHub(config());
    try {
      for (let essai = 0; ; essai++) {
        const ops = attente(), distant = await gh.getFile(FICHIER);
        const texte = distant?.text ?? '';
        if (!ops.length) { ecrire('cm.carnet', { texte, sha: distant?.sha ?? null }); break; }
        const nouveau = ecrireCarnet(appliquer(lireCarnet(texte), ops));
        try {
          const sha = nouveau === texte ? distant.sha : await gh.putFile(FICHIER, nouveau, message(ops), distant?.sha);
          ecrire('cm.carnet', { texte: nouveau, sha });
          ecrire('cm.attente', attente().slice(ops.length)); // ce qui a été ajouté pendant l'envoi reste en attente
          if (!attente().length) break;
        } catch (e) {
          if ((e.status === 409 || e.status === 422) && essai < 3) continue; // le fichier a changé entre-temps
          throw e;
        }
      }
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
