// Gestion centralisée des erreurs de l'API.
//
// Express 4 ignore les erreurs des fonctions `async` : sans ce fichier, une
// erreur imprévue arrête le serveur ou laisse l'écran attendre sans fin.
// Ce module doit être importé AVANT la déclaration des routes.
import Layer from 'express/lib/router/layer.js';

const original = Layer.prototype.handle_request;
Layer.prototype.handle_request = function handleRequest(req, res, next) {
  const fn = this.handle;
  // Les gestionnaires d'erreurs (4 paramètres) gardent le comportement normal.
  if (fn.length > 3) return original.call(this, req, res, next);
  try {
    const result = fn(req, res, next);
    if (result && typeof result.catch === 'function') {
      result.catch((err) => next(err || new Error('Erreur inconnue')));
    }
  } catch (err) {
    next(err);
  }
};

// Erreur dont le message est destiné à l'utilisatrice.
export function badRequest(message) {
  return Object.assign(new Error(message), { status: 400, expose: true });
}

// Nombre facultatif : vide → null ; virgule décimale acceptée ; sinon erreur
// claire (plutôt qu'une valeur perdue sans message).
export function optionalNumber(value, label) {
  if (value === '' || value == null) return null;
  const n = Number(typeof value === 'string' ? value.trim().replace(',', '.') : value);
  if (!Number.isFinite(n)) throw badRequest(`Nombre invalide pour « ${label} »`);
  return n;
}

export function apiNotFound(req, res) {
  res.status(404).json({ error: 'Adresse inconnue' });
}

// Dernier maillon : répond toujours en JSON et en français.
// eslint-disable-next-line no-unused-vars -- Express exige les 4 paramètres
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.expose && err.status === 400 && !err.type) {
    return res.status(400).json({ error: err.message });
  }
  if (err.expose && err.status === 429) {
    return res.status(429).set('Retry-After', String(err.retryAfter)).json({ error: err.message });
  }
  if (err.code === 'LIMIT_FILE_SIZE' || err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Fichier ou texte trop volumineux' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Requête illisible' });
  }
  // 22P02 / 22003 : Postgres refuse une valeur (ex. identifiant non numérique).
  if (err.code === '22P02' || err.code === '22003') {
    return res.status(400).json({ error: 'Valeur invalide' });
  }
  // Ni corps de requête ni paramètres dans les journaux : données médicales.
  console.error(`Erreur sur ${req.method} (${err.code || err.name})`, err.stack);
  return res.status(500).json({ error: 'Une erreur est survenue. Réessayez dans un instant.' });
}
