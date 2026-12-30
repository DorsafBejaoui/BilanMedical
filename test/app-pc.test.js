// L'app du PC : sa base est mise à jour au démarrage sans rien perdre, et
// aucune connexion n'est demandée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ON_POSTGRES, startApp } from './aide/serveur.js';

const skip = ON_POSTGRES && 'concerne uniquement SQLite';
const { db, call } = ON_POSTGRES ? {} : await startApp();

test('une base existante est complétée sans toucher aux données', { skip }, async () => {
  await call('PUT', '/profile', { profile: 1, body: { name: 'Personne fictive', notes: 'Note inventée' } });
  await db.run('INSERT INTO site_auth (password_hash, reset_email) VALUES (?, ?)', ['empreinte', 'test@example.com']);
  const read = async () => [await db.all('SELECT * FROM profiles'), await db.all('SELECT * FROM site_auth')];
  const before = await read();

  // Retour à l'ancien schéma, puis deux démarrages de suite sur ce fichier.
  await db.run('ALTER TABLE site_auth DROP COLUMN session_version');
  await db.run('DROP TABLE auth_limits');
  await import('../server/src/db/sqlite.js?demarrage=2');
  await import('../server/src/db/sqlite.js?demarrage=3');

  assert.deepEqual(await read(), before);
  assert.deepEqual(await db.all('SELECT * FROM auth_limits'), []);
});

test('aucune connexion demandée', { skip }, async () => {
  assert.deepEqual((await call('GET', '/health')).body, { ok: true, authRequired: false });
  assert.equal((await call('GET', '/profiles')).status, 200);
});
