// Pièges de la mise en ligne, vérifiés sans Vercel : ils ne se voient jamais
// en local et ont déjà cassé le site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf-8');
const { rewrites } = JSON.parse(read('vercel.json'));

test('12 fonctions au plus (limite du plan gratuit)', () => {
  const files = readdirSync(new URL('api/', ROOT), { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  assert.ok(files.length <= 12, `api/ contient ${files.length} fichiers`);
});

test("toute l'API passe par la fonction unique api/index.js", () => {
  assert.deepEqual(rewrites[0], { source: '/api/(.*)', destination: '/api' });
  assert.ok(existsSync(new URL('api/index.js', ROOT)));
});

test('chaque page peut être rechargée : son adresse est dans vercel.json', () => {
  const pages = [...read('client/src/App.jsx').matchAll(/<Route\s+path="(\/[^"*]+)"/g)].map((m) => m[1]);
  assert.ok(pages.length >= 7, 'aucune page trouvée dans App.jsx : adaptez ce test');
  const known = rewrites.filter((r) => r.destination === '/index.html').map((r) => r.source);
  assert.deepEqual(pages.filter((p) => !known.includes(p)), [], 'pages à ajouter dans vercel.json');
});
