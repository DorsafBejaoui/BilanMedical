// Route Vercel explicite (fichier litéral, pas de catch-all dynamique :
// voir commentaire dans [...path].js pour le pourquoi). Réexporte
// l'application Express partagée, identique au serveur local.
export { default } from '../../../server/src/index.js';
