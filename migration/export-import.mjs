// Copie ponctuelle des données de la base SQLite locale vers Supabase (Postgres).
//
// SÉCURITÉ : la base SQLite locale est ouverte en LECTURE SEULE (readonly: true).
// Ce script n'écrit jamais dans votre fichier .db local — seulement dans Supabase.
//
// Usage :
//   cd migration
//   npm install
//   SQLITE_PATH=/chemin/vers/bilanmedical.db DATABASE_URL=postgresql://... node export-import.mjs
//
// Par défaut, SQLITE_PATH pointe vers ../data/bilanmedical.db (chemin du projet
// en mode développement). En usage Electron, donnez le chemin réel du fichier
// (visible dans %APPDATA%\Suivi Ma Santé\bilanmedical.db sous Windows).

import Database from 'better-sqlite3';
import postgres from 'postgres';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const sqlitePath = process.env.SQLITE_PATH || join(__dirname, '..', 'data', 'bilanmedical.db');
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('❌ DATABASE_URL manquante (chaîne de connexion Postgres/Supabase).');
  process.exit(1);
}

console.log(`📂 Lecture (seule) de : ${sqlitePath}`);
const sqlite = new Database(sqlitePath, { readonly: true, fileMustExist: true });

const sql = postgres(databaseUrl, { ssl: 'require', prepare: false });

// Tables dans l'ordre de dépendance des clés étrangères (parents avant enfants).
const PARENT_TABLES = [
  'profiles',
  'measurements', 'bilans', 'appointments', 'summaries',
  'blood_tests', 'radiology_reports', 'profile_activities',
  'medications', 'marker_references',
];
const CHILD_TABLES = ['blood_results']; // dépend de blood_tests

async function countRows(table, { postgresTable = false } = {}) {
  if (postgresTable) {
    const [row] = await sql`SELECT COUNT(*)::int AS n FROM ${sql(table)}`;
    return row.n;
  }
  return sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
}

// Insère toutes les lignes d'une table SQLite dans la table Postgres
// correspondante, en conservant les identifiants d'origine (nécessaire pour
// préserver les relations entre tables).
async function copyTable(table) {
  const rows = sqlite.prepare(`SELECT * FROM ${table}`).all();
  if (rows.length === 0) return 0;

  for (const row of rows) {
    const cols = Object.keys(row);
    await sql`INSERT INTO ${sql(table)} ${sql(row, ...cols)}`;
  }

  // Resynchronise la séquence auto-incrémentée (les ID ont été insérés
  // explicitement) pour que les prochains INSERT depuis l'application web
  // ne rentrent pas en conflit avec les ID importés.
  const hasIdColumn = Object.keys(rows[0]).includes('id');
  if (hasIdColumn) {
    await sql`SELECT setval(pg_get_serial_sequence(${table}, 'id'), COALESCE((SELECT MAX(id) FROM ${sql(table)}), 1), true)`;
  }

  return rows.length;
}

async function main() {
  // Garde-fou : si la cible contient déjà des données, on n'écrase rien.
  const existingProfiles = await countRows('profiles', { postgresTable: true });
  if (existingProfiles > 0) {
    console.error(
      `❌ La base Supabase contient déjà ${existingProfiles} profil(s). ` +
      `Pour éviter un doublon, ce script s'arrête. Videz les tables manuellement ` +
      `dans Supabase si vous voulez relancer un import propre.`
    );
    process.exit(1);
  }

  console.log('\n🚚 Copie en cours...\n');
  const report = [];

  for (const table of [...PARENT_TABLES, ...CHILD_TABLES]) {
    const before = await countRows(table);
    const copied = await copyTable(table);
    const after = await countRows(table, { postgresTable: true });
    report.push({ table, sqlite: before, postgres: after, ok: before === after });
    console.log(`  ${before === after ? '✅' : '⚠️'} ${table.padEnd(20)} SQLite: ${before}  →  Supabase: ${after}`);
  }

  const allOk = report.every((r) => r.ok);
  console.log(allOk
    ? '\n✅ Migration terminée : tous les comptages correspondent.'
    : '\n⚠️ Migration terminée avec des écarts — vérifiez les lignes ci-dessus.');

  sqlite.close();
  await sql.end();
}

main().catch((err) => {
  console.error('❌ Erreur pendant la migration :', err);
  process.exit(1);
});
