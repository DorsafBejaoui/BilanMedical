// Filet de sécurité pour toute route /api/* non couverte explicitement
// ailleurs dans ce dossier (voir les fichiers litéraux à côté : ce
// catch-all dynamique s'est avéré ne pas être déclenché par Vercel pour
// les chemins à 2 segments ou plus sous /api/, ex. /api/blood/catalog ou
// /api/profile/activities — d'où la nécessité de fichiers explicites par
// route). Délègue à l'application Express partagée (identique au serveur
// local). DATABASE_URL (définie dans les variables d'environnement
// Vercel) fait automatiquement basculer server/src/db/index.js sur le
// pilote Postgres.
export { default } from '../server/src/index.js';
