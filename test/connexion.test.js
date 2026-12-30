// La porte d'entrée du site : sans mot de passe, aucune donnée ne sort.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { PASSWORD, startApp } from './aide/serveur.js';
import { MODULES } from './aide/modules.js';

const { db, call, login } = await startApp({ web: true });
const anonymous = { cookie: null };

test('sans connexion, toutes les données sont refusées', async () => {
  const paths = [...MODULES.map((m) => m.path), '/profiles', '/profile', '/stats', '/synthesis', '/export', '/blood/summary', '/blood/references', '/profile/activities'];
  for (const path of paths) {
    for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
      assert.equal((await call(method, path, { ...anonymous, profile: 1 })).status, 401, `${method} ${path}`);
    }
  }
});

test('sans connexion, seuls l’état du site et la page de connexion répondent', async () => {
  assert.deepEqual((await call('GET', '/health', anonymous)).body, { ok: true, authRequired: true });
  assert.deepEqual((await call('GET', '/auth', anonymous)).body, { authenticated: false });
  for (const action of ['change-password', 'set-reset-email']) {
    const body = { action, currentPassword: PASSWORD, newPassword: 'nouveau-mot-de-passe', email: 'test@example.com' };
    assert.equal((await call('POST', '/auth', { ...anonymous, body })).status, 401, action);
  }
});

test('mauvais mot de passe refusé, bon mot de passe accepté', async () => {
  const bad = await login('faux');
  assert.equal(bad.status, 401);
  assert.equal(bad.cookie, undefined);

  const good = await login();
  assert.equal(good.status, 200);
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax']) assert.match(good.headers.get('set-cookie'), new RegExp(flag));
  assert.equal((await call('GET', '/profiles', { cookie: good.cookie })).status, 200);
});

test('un cookie modifié ou expiré ne donne aucun accès', async () => {
  const { cookie } = await login();
  const name = cookie.split('=')[0];
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() - 1000 })).toString('base64url');
  const signature = createHmac('sha256', process.env.AUTH_SECRET).update(payload).digest('base64url');
  for (const forged of [cookie.slice(0, -3), `${cookie}x`, `${name}=n’importe-quoi`.replace('’', ''), `${name}=${payload}.${signature}`]) {
    assert.equal((await call('GET', '/profiles', { cookie: forged })).status, 401);
  }
});

test('changer le mot de passe : l’ancien ne marche plus', async () => {
  const change = (currentPassword, newPassword) =>
    call('POST', '/auth', { body: { action: 'change-password', currentPassword, newPassword } });
  assert.equal((await change('faux', 'nouveau-mot-de-passe')).status, 401);
  assert.equal((await change(PASSWORD, 'court')).status, 400);
  assert.equal((await change(PASSWORD, 'nouveau-mot-de-passe')).status, 200);
  assert.equal((await login(PASSWORD)).status, 401);

  const { cookie } = await login('nouveau-mot-de-passe');
  call.cookie = cookie;
  assert.equal((await change('nouveau-mot-de-passe', PASSWORD)).status, 200);
  call.cookie = (await login()).cookie;
});

test('mot de passe oublié : le lien va toujours vers le vrai site et ne sert qu’une fois', async (t) => {
  // Faux service d'email : on intercepte l'envoi, rien ne part sur Internet.
  const emails = [];
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (!String(url?.url ?? url).includes('resend.com')) return realFetch(url, init);
    emails.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ id: 'fictif' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  process.env.RESEND_API_KEY = 're_fictif';

  await call('POST', '/auth', { body: { action: 'set-reset-email', email: 'test@example.com' } });
  const forgot = async () => {
    const res = await call('POST', '/auth', {
      ...anonymous,
      headers: { Origin: 'https://autre-site.example', 'X-Forwarded-Host': 'autre-site.example' },
      body: { action: 'forgot-password' },
    });
    assert.equal(res.status, 200);
    assert.ok(!JSON.stringify(res.body).includes('test@example.com'), 'la réponse ne doit pas révéler l’adresse');
    return new URL(emails.at(-1).html.match(/href="([^"]+)"/)[1]);
  };
  const reset = (token, newPassword) => call('POST', '/auth', { ...anonymous, body: { action: 'reset-password', token, newPassword } });

  const link = await forgot();
  assert.equal(emails.length, 1);
  assert.equal(link.origin, 'https://bilanmedical-web.vercel.app');
  const token = link.searchParams.get('token');
  assert.equal((await reset('jeton-invente', 'mot-de-passe-pirate')).status, 400);
  assert.equal((await reset(token, 'mot-de-passe-choisi')).status, 200);
  assert.equal((await login('mot-de-passe-choisi')).status, 200);
  assert.equal((await reset(token, 'deuxieme-utilisation')).status, 400);

  const expired = (await forgot()).searchParams.get('token');
  await db.run('UPDATE site_auth SET reset_token_expires = ?', [new Date(Date.now() - 1000).toISOString()]);
  assert.equal((await reset(expired, 'mot-de-passe-tardif')).status, 400);
});
