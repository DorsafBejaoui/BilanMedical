// Route Vercel explicite, purement littérale (aucun segment dynamique).
// L'ancienne version utilisait un catch-all "optionnel" ([[...rest]].js)
// pour couvrir aussi bien la liste (0 segment en plus) que la suppression
// (1 segment en plus) : le cas à 0 segment capturé échouait de la même
// façon que les captures à 2+ segments (voir [...path].js). L'identifiant
// à supprimer passe maintenant par un paramètre de requête (?id=...), ce
// qui rend ce chemin toujours purement littéral.
export { default } from '../../server/src/index.js';
