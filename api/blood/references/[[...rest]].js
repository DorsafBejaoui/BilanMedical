// Route Vercel explicite (groupe de routes sœurs). Catch-all "optionnel"
// qui ne capture qu'au plus 1 segment supplémentaire à cette position —
// voir le commentaire dans [...path].js (ce dossier) pour le contexte :
// un catch-all capturant 2+ segments n'est pas déclenché par Vercel pour
// ce projet. Réexporte l'application Express partagée (identique au
// serveur local) ; c'est elle qui fait le routage précis par la suite.
export { default } from '../../../server/src/index.js';
