// Vérifie que le site en ligne répond, SANS se connecter : aucune donnée n'est lue.
//   node scripts/verifier-site.mjs [adresse]
//
// Une adresse de l'API doit répondre 401 (« connectez-vous »). Un 404 veut dire
// que Vercel ne la trouve pas ; un 200, que des données sortent sans mot de passe.
import { readFileSync } from 'node:fs';

const SITE = process.argv[2] || 'https://bilanmedical-web.vercel.app';
const { rewrites } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf-8'));

const isJson = (r) => r.type.includes('application/json');
const isPage = (r) => r.type.includes('text/html') && r.text.includes('id="root"');
const checks = [
  ['/api/health', (r) => r.status === 200 && isJson(r) && JSON.parse(r.text).authRequired === true],
  ['/api/auth', (r) => r.status === 200 && isJson(r) && JSON.parse(r.text).authenticated === false],
  // De 1 à 4 segments : c'est sur ces longueurs que Vercel a déjà échoué.
  ...['/profiles', '/export', '/blood/tests', '/radiology/1', '/profile/activities?id=1', '/measurements/series/poids', '/blood/references/a/b']
    .map((path) => [`/api${path}`, (r) => r.status === 401 && isJson(r)]),
  ...['/', ...rewrites.filter((r) => r.destination === '/index.html').map((r) => r.source)]
    .map((path) => [path, (r) => r.status === 200 && isPage(r)]),
];

async function visit(path) {
  const res = await fetch(SITE + path, { redirect: 'manual', signal: AbortSignal.timeout(20_000) });
  return { status: res.status, type: res.headers.get('content-type') || '', text: await res.text() };
}

let failures = 0;
for (const [path, isOk] of checks) {
  let seen = '';
  let ok = false;
  // Trois essais : la bascule vers la nouvelle version peut prendre un instant.
  for (let i = 0; i < 3 && !ok; i++) {
    if (i) await new Promise((resolve) => setTimeout(resolve, 5000));
    try {
      const res = await visit(path);
      seen = `${res.status} ${res.type.split(';')[0]}`;
      ok = isOk(res);
    } catch (err) {
      seen = err.message;
    }
  }
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${path} → ${seen}`);
}
if (failures) {
  console.error(`\n${failures} adresse(s) en erreur sur ${SITE}. Annuler la dernière mise en ligne, puis chercher la cause.`);
  process.exit(1);
}
console.log(`\nLe site répond correctement (${checks.length} adresses).`);
