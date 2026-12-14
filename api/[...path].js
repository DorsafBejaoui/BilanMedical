// Point d'entrée serverless Vercel : capture toute requête sous /api/* et la
// délègue à l'application Express partagée (identique au serveur local).
// DATABASE_URL (définie dans les variables d'environnement Vercel) fait
// automatiquement basculer server/src/db/index.js sur le pilote Postgres.
export { default } from '../server/src/index.js';
