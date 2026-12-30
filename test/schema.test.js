// Les deux bases doivent rester jumelles : une colonne ajoutée dans sqlite.js
// et oubliée dans migration/schema.sql marche en local et casse le site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ON_POSTGRES, startApp } from './aide/serveur.js';

const skip = !ON_POSTGRES && 'comparaison faite par « npm run test:web »';
const { db } = ON_POSTGRES ? await startApp() : {};

test('mêmes tables et mêmes colonnes en SQLite et en Postgres', { skip }, async (t) => {
  process.env.DB_PATH = ':memory:';
  const { default: sqlite } = await import('../server/src/db/sqlite.js').catch((err) => {
    // SQLite est compilé pour UNE version de Node ; le site, lui, ne s'en sert pas.
    if (err.code === 'ERR_DLOPEN_FAILED') return {};
    throw err;
  });
  if (!sqlite) return t.skip(`SQLite n'est pas compilé pour Node ${process.versions.node}`);
  const names = (rows) => rows.map((r) => r.name).sort();
  assert.deepEqual(
    names(await sqlite.all("SELECT m.name || '.' || c.name AS name FROM sqlite_master m JOIN pragma_table_info(m.name) c WHERE m.type = 'table' AND m.name NOT LIKE 'sqlite_%'")),
    names(await db.all("SELECT table_name || '.' || column_name AS name FROM information_schema.columns WHERE table_schema = 'public'"))
  );
});

test('Supabase : la protection par ligne (RLS) est active sur toutes les tables', { skip }, async () => {
  const open = await db.all("SELECT relname AS name FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity");
  assert.deepEqual(open.map((t) => t.name), []);
});
