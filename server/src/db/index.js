// Sélecteur de pilote de base de données.
// - DATABASE_URL absente (local / Electron) → SQLite (comportement inchangé)
// - DATABASE_URL présente (déploiement web, Supabase/Postgres) → pilote Postgres
//
// Les deux pilotes exposent la même interface async : get, all, run, transaction.
// Tout le reste du code serveur (routes, logique métier) est ainsi partagé à
// 100 % entre les deux environnements.
let db;

if (process.env.DATABASE_URL) {
  const { default: postgresDb } = await import('./postgres.js');
  db = postgresDb;
} else {
  const { default: sqliteDb } = await import('./sqlite.js');
  db = sqliteDb;
}

export default db;
