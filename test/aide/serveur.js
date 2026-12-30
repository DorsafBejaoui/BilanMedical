// Démarre l'application sur une base JETABLE, pour les tests.
//
// Deux configurations, comme dans la vraie vie :
//   npm test          → l'app locale : SQLite, pas de connexion demandée
//   npm run test:web  → le site : Postgres, session obligatoire
//
// Garde-fou : ce fichier ne lit jamais DATABASE_URL et ne touche jamais au
// dossier data/. Une vraie base ne peut pas être utilisée par erreur.
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after } from 'node:test';

export const ON_POSTGRES = !!process.env.TEST_DATABASE_URL;
export const PASSWORD = 'mot-de-passe-fictif';

const ROOT = new URL('../../', import.meta.url);

async function createPostgresDatabase() {
  const url = new URL(process.env.TEST_DATABASE_URL);
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('TEST_DATABASE_URL doit viser cette machine (localhost), jamais une vraie base.');
  }
  const { default: postgres } = await import('postgres');
  const options = { ssl: 'require', max: 1, onnotice: () => {} };
  const name = `bms_test_${randomBytes(6).toString('hex')}`;

  const admin = postgres(url.href, options);
  await admin.unsafe(`CREATE DATABASE ${name}`);
  url.pathname = `/${name}`;

  const client = postgres(url.href, options);
  await client.unsafe(readFileSync(new URL('migration/schema.sql', ROOT), 'utf-8'));
  await client.end();

  return {
    url: url.href,
    remove: async () => {
      await admin.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await admin.end();
    },
  };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// À appeler une seule fois par fichier de test (chaque fichier a son processus).
// `web: true` impose la connexion par mot de passe, comme sur le site.
export async function startApp({ web = ON_POSTGRES } = {}) {
  const cleanups = [];
  after(async () => { for (const clean of cleanups.reverse()) await clean(); });

  for (const name of ['DATABASE_URL', 'VERCEL', 'APP_URL', 'RESEND_API_KEY', 'NODE_ENV']) delete process.env[name];

  if (ON_POSTGRES) {
    const database = await createPostgresDatabase();
    process.env.DATABASE_URL = database.url;
    cleanups.push(database.remove);
  } else {
    const dir = mkdtempSync(join(tmpdir(), 'suivi-test-'));
    process.env.DB_PATH = join(dir, 'test.db');
    cleanups.push(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  }

  const port = await freePort();
  process.env.PORT = String(port);
  process.env.OCR_ENABLED = 'false';
  if (web) {
    process.env.VERCEL = '1';
    process.env.AUTH_SECRET = randomBytes(32).toString('hex');
  }

  const { default: app } = await import('../../server/src/index.js');
  const { default: db } = await import('../../server/src/db/index.js');

  if (web) {
    const { default: bcrypt } = await import('bcryptjs');
    await db.run('INSERT INTO site_auth (password_hash) VALUES (?)', [await bcrypt.hash(PASSWORD, 4)]);
    // Sur Vercel, l'application n'écoute pas elle-même : on le fait à sa place.
    app.listen(port, '127.0.0.1');
  }

  const base = `http://127.0.0.1:${port}/api`;
  for (let i = 0; ; i++) {
    try { await fetch(`${base}/health`); break; } catch (err) {
      if (i === 100) throw new Error(`Le serveur de test ne démarre pas : ${err.message}`);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  // call('POST', '/profiles', { body: { name: 'A' } }) → { status, body, headers }
  async function call(method, path, { profile, body, file, cookie = call.cookie, headers = {} } = {}) {
    const init = { method, headers: { ...headers } };
    if (profile) init.headers['X-Profile-Id'] = String(profile);
    if (cookie) init.headers.cookie = cookie;
    if (file) {
      init.body = new FormData();
      init.body.append('file', new Blob([file.content]), file.name);
    } else if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    const res = await fetch(base + path, init);
    const text = await res.text();
    let parsed = null;
    if (text) try { parsed = JSON.parse(text); } catch { parsed = text; }
    return { status: res.status, body: parsed, headers: res.headers };
  }

  const login = async (password = PASSWORD) => {
    const res = await call('POST', '/auth', { cookie: null, body: { action: 'login', password } });
    return { ...res, cookie: res.headers.get('set-cookie')?.split(';')[0] };
  };

  const createProfile = async (name) => (await call('POST', '/profiles', { body: { name } })).body.id;

  // Les fichiers de test qui ne parlent pas de connexion sont connectés d'office.
  if (web) call.cookie = (await login()).cookie;

  return { base, db, call, login, createProfile };
}
