// Export local, SANS connexion réseau : lit la base SQLite (lecture seule)
// et écrit un fichier JSON contenant toutes les données. À utiliser quand la
// connexion directe à Supabase échoue depuis votre réseau (export-import.mjs).
//
// Usage :
//   cd migration
//   set SQLITE_PATH=..\data\bilanmedical.db   (ou le chemin réel de votre .db)
//   node export-json.mjs
//
// Le fichier migration/export.json est alors créé : copiez son contenu et
// envoyez-le (aucune connexion internet requise pour cette étape).

import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { writeFileSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const sqlitePath = process.env.SQLITE_PATH || join(__dirname, '..', 'data', 'bilanmedical.db');

console.log(`📂 Lecture (seule) de : ${sqlitePath}`);
const sqlite = new Database(sqlitePath, { readonly: true, fileMustExist: true });

const TABLES = [
  'profiles',
  'measurements', 'bilans', 'appointments', 'summaries',
  'blood_tests', 'radiology_reports', 'profile_activities',
  'medications', 'marker_references', 'blood_results',
];

const dump = {};
for (const table of TABLES) {
  const rows = sqlite.prepare(`SELECT * FROM ${table}`).all();
  dump[table] = rows;
  console.log(`  ${table.padEnd(20)} ${rows.length} ligne(s)`);
}

sqlite.close();

const outPath = join(__dirname, 'export.json');
writeFileSync(outPath, JSON.stringify(dump, null, 2), 'utf-8');
console.log(`\n✅ Export écrit dans : ${outPath}`);
console.log('Ouvrez ce fichier et copiez tout son contenu.');
