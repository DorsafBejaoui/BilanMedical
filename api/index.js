// Point d'entrée unique de l'API sur Vercel : vercel.json y renvoie tout
// /api/*, et l'application Express partagée (la même qu'en local) choisit la
// route. Inutile d'ajouter un fichier ici pour une nouvelle route.
export { default } from '../server/src/index.js';
