// Résistance de la porte d'entrée du site : tentatives limitées, sessions
// révocables, lien de réinitialisation à usage unique.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { PASSWORD, startApp } from './aide/serveur.js';

const { db, call } = await startApp({ web: true });
const NEW_PASSWORD = 'nouveau-mot-de-passe';

// Les adresses utilisées sont réservées aux exemples (RFC 5737 et 3849).
const from = (ip, headers = {}) => ({ ...headers, 'X-Vercel-Forwarded-For': ip });
const post = (body, { ip = '192.0.2.1', cookie = null, headers } = {}) =>
  call('POST', '/auth', { cookie, headers: from(ip, headers), body });
const login = (password, options) => post({ action: 'login', password }, options);
const change = (currentPassword, newPassword, options) => post({ action: 'change-password', currentPassword, newPassword }, options);
const forgot = (options) => post({ action: 'forgot-password' }, options);
const reset = (token, newPassword, options) => post({ action: 'reset-password', token, newPassword }, options);

const cookies = (res) => Object.fromEntries(res.headers.getSetCookie().map((c) => c.split(';')[0].split(/=(.*)/s)));
const session = (res) => `bms_session=${cookies(res).bms_session}`;
const device = (res) => `bms_device=${cookies(res).bms_device}`;
const access = async (cookie) => {
  const { status } = await call('GET', '/profiles', { cookie });
  const { body } = await call('GET', '/auth', { cookie });
  assert.equal(body.authenticated, status === 200, 'les deux contrôles doivent être d’accord');
  return status;
};
const statuses = (responses) => responses.reduce((n, r) => ({ ...n, [r.status]: (n[r.status] || 0) + 1 }), {});
const times = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));
const endWindows = () => db.run('UPDATE auth_limits SET reset_at = ?', [Date.now() - 1]);
const sign = (payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${createHmac('sha256', process.env.AUTH_SECRET).update(body).digest('base64url')}`;
};

// Faux service d'email : rien ne part sur Internet.
function fakeEmails(t, delay = 0) {
  const emails = [];
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (!String(url?.url ?? url).includes('resend.com')) return realFetch(url, init);
    await new Promise((resolve) => setTimeout(resolve, delay));
    emails.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ id: 'fictif' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  process.env.RESEND_API_KEY = 're_fictif';
  return emails;
}
const lastToken = (emails) => new URL(emails.at(-1).html.match(/href="([^"]+)"/)[1]).searchParams.get('token');

const initial = await db.get('SELECT password_hash FROM site_auth');
beforeEach(async () => {
  await db.run('DELETE FROM auth_limits');
  await db.run('UPDATE site_auth SET password_hash = ?, reset_email = ?, reset_token = NULL', [initial.password_hash, 'test@example.com']);
});

test('connexion : 10 essais simultanés au plus par adresse, puis de nouveau possible', async () => {
  const responses = await times(30, () => login('faux'));
  assert.deepEqual(statuses(responses), { 401: 10, 429: 20 });
  const blocked = await login(PASSWORD);
  assert.equal(blocked.status, 429);
  assert.match(blocked.body.error, /Trop de tentatives.*Réessayez dans 1[45] minutes/);
  assert.ok(Number(blocked.headers.get('retry-after')) > 800);
  assert.equal(blocked.headers.getSetCookie().length, 0);
  assert.equal((await login(PASSWORD, { ip: '192.0.2.2' })).status, 200, 'une autre adresse n’est pas bloquée');

  await endWindows();
  assert.equal((await login(PASSWORD)).status, 200);
});

test('un essai refusé ne prolonge pas l’attente', async () => {
  await times(11, () => login('faux'));
  const { reset_at: before } = await db.get('SELECT MAX(reset_at) AS reset_at FROM auth_limits');
  assert.ok(Number(before) > Date.now());
  await times(5, () => login('faux'));
  assert.equal((await db.get('SELECT MAX(reset_at) AS reset_at FROM auth_limits')).reset_at, before);
});

test('se connecter normalement n’épuise pas la limite', async () => {
  for (let i = 0; i < 15; i++) assert.equal((await login(PASSWORD)).status, 200);
});

test('une adresse falsifiée par le visiteur ne contourne pas la limite', async () => {
  const forged = (i) => ({ 'X-Forwarded-For': `198.51.100.${i}`, 'X-Real-Ip': `198.51.100.${i}`, Forwarded: `for=198.51.100.${i}` });
  assert.deepEqual(statuses(await times(12, (i) => login('faux', { headers: forged(i) }))), { 401: 10, 429: 2 });
  // Sans l'en-tête de Vercel : tout le monde partage la même limite.
  const direct = (i) => call('POST', '/auth', { cookie: null, headers: forged(i), body: { action: 'login', password: 'faux' } });
  assert.deepEqual(statuses(await times(12, direct)), { 401: 10, 429: 2 });
});

test('IPv6 : un même réseau (/64) compte pour une seule adresse', async () => {
  assert.deepEqual(statuses(await times(12, (i) => login('faux', { ip: `2001:db8:0:1::${i + 1}` }))), { 401: 10, 429: 2 });
  assert.equal((await login('faux', { ip: '2001:db8:0:1:a:b:c:d' })).status, 429);
  assert.equal((await login('faux', { ip: '2001:db8:0:2::1' })).status, 401);
});

test('changer le mot de passe : les essais du mot de passe actuel sont limités aussi', async () => {
  const cookie = session(await login(PASSWORD));
  assert.deepEqual(statuses(await times(15, () => change('faux', NEW_PASSWORD, { cookie }))), { 401: 10, 429: 5 });
  assert.equal((await change(PASSWORD, NEW_PASSWORD, { cookie })).status, 429);
  assert.equal(await access(cookie), 200, 'la session en cours continue');
});

test('essais répartis sur beaucoup d’adresses : arrêtés, sans bloquer un appareil connu', async () => {
  const known = device(await login(PASSWORD));
  const spread = await times(70, (i) => login('faux', { ip: `198.51.100.${i}` }));
  assert.deepEqual(statuses(spread), { 401: 50, 429: 20 });
  assert.equal((await login(PASSWORD, { ip: '203.0.113.1' })).status, 429, 'appareil inconnu');
  assert.equal((await login(PASSWORD, { ip: '203.0.113.1', cookie: known })).status, 200, 'appareil connu');
  assert.equal((await login(PASSWORD, { ip: '203.0.113.1', cookie: `${known}x` })).status, 429, 'preuve falsifiée');
  await endWindows();
  assert.equal((await login(PASSWORD, { ip: '203.0.113.1' })).status, 200);
});

test('un inconnu sur la même adresse ne bloque pas un appareil connu', async () => {
  const known = device(await login(PASSWORD));
  await times(12, () => login('faux'));
  assert.equal((await login(PASSWORD)).status, 429);
  assert.equal((await login(PASSWORD, { cookie: known })).status, 200);
});

test('insister pendant un blocage général n’use pas les essais de l’adresse', async () => {
  await times(50, (i) => login('faux', { ip: `198.51.100.${i}` }));
  assert.deepEqual(statuses(await times(12, () => login(PASSWORD, { ip: '203.0.113.1' }))), { 429: 12 });
  await db.run('UPDATE auth_limits SET reset_at = ? WHERE hits >= 50', [Date.now() - 1]);
  assert.equal((await login(PASSWORD, { ip: '203.0.113.1' })).status, 200);
});

test('après une réinitialisation, on peut se connecter tout de suite', async (t) => {
  const emails = fakeEmails(t);
  const known = device(await login(PASSWORD));
  await times(12, () => login('faux', { cookie: known }));
  assert.equal((await login(PASSWORD, { cookie: known })).status, 429);
  await forgot({ cookie: known });
  assert.equal((await reset(lastToken(emails), NEW_PASSWORD, { cookie: known })).status, 200);
  assert.equal((await login(NEW_PASSWORD, { cookie: known })).status, 200);
});

test('la preuve d’appareil connu ne donne ni accès, ni essais illimités', async () => {
  const known = device(await login(PASSWORD));
  assert.equal(await access(known), 401);
  assert.equal(await access(known.replace('bms_device', 'bms_session')), 401);
  assert.deepEqual(statuses(await times(15, (i) => login('faux', { ip: `198.51.100.${i}`, cookie: known }))), { 401: 10, 429: 5 });
});

test('les compteurs périmés sont effacés et aucune adresse n’est lisible en base', async () => {
  await times(20, (i) => login('faux', { ip: `198.51.100.${i}` }));
  const rows = await db.all('SELECT * FROM auth_limits');
  assert.equal(rows.length, 21, '20 adresses et le total');
  assert.ok(!JSON.stringify(rows).includes('198.51'));
  await endWindows();
  await login('faux');
  assert.ok((await db.all('SELECT * FROM auth_limits')).length <= 2);
});

test('mot de passe oublié : demandes limitées par adresse et au total', async (t) => {
  const emails = fakeEmails(t);
  const known = device(await login(PASSWORD));
  assert.deepEqual(statuses(await times(5, () => forgot())), { 200: 3, 429: 2 });
  assert.deepEqual(statuses(await times(5, (i) => forgot({ ip: `198.51.100.${i}` }))), { 200: 1, 429: 4 });
  assert.equal(emails.length, 4);
  assert.equal((await forgot({ ip: '203.0.113.1', cookie: known })).status, 200, 'appareil connu');
  assert.match((await forgot()).body.error, /Réessayez dans/);
  await endWindows();
  assert.equal((await forgot()).status, 200);
});

test('mot de passe oublié : rien ne révèle si un email existe, pas même la durée', async (t) => {
  const emails = fakeEmails(t, 400);
  const timed = async (ip) => {
    const start = Date.now();
    const responses = await times(4, () => forgot({ ip }));
    return { ms: Date.now() - start, answers: responses.map((r) => [r.status, JSON.stringify(r.body)]).sort() };
  };
  const withEmail = await timed('192.0.2.10');
  assert.equal(emails.length, 3);
  await db.run('DELETE FROM auth_limits');
  await db.run('UPDATE site_auth SET reset_email = NULL');
  const without = await timed('192.0.2.10');
  assert.equal(emails.length, 3);
  assert.deepEqual(without.answers, withEmail.answers);
  assert.ok(Math.abs(withEmail.ms - without.ms) < 300, `${withEmail.ms} ms contre ${without.ms} ms`);
});

test('changer le mot de passe : cet appareil reste connecté, les autres non', async () => {
  const mine = session(await login(PASSWORD));
  const other = session(await login(PASSWORD));
  assert.equal(await access(other), 200);

  const res = await change(PASSWORD, NEW_PASSWORD, { cookie: mine });
  assert.equal(res.status, 200);
  assert.equal(await access(session(res)), 200);
  assert.equal(await access(other), 401);
  assert.equal(await access(mine), 401, 'l’ancien cookie de cet appareil est remplacé');
  for (const action of ['change-password', 'set-reset-email']) {
    const refused = await post({ action, currentPassword: NEW_PASSWORD, newPassword: PASSWORD, email: 'x@example.com' }, { cookie: other });
    assert.equal(refused.status, 401);
    assert.equal(refused.body.reason, 'session', 'l’écran doit revenir à la connexion');
  }
});

test('deux changements simultanés : un seul est accepté', async () => {
  const cookie = session(await login(PASSWORD));
  const responses = await Promise.all(['premier-choix', 'deuxieme-choix'].map((p) => change(PASSWORD, p, { cookie })));
  assert.equal(responses.filter((r) => r.status === 200).length, 1);
  assert.equal(await access(session(responses.find((r) => r.status === 200))), 200);
});

test('réinitialiser le mot de passe déconnecte tous les appareils', async (t) => {
  const emails = fakeEmails(t);
  const cookie = session(await login(PASSWORD));
  await forgot();
  assert.equal(await access(cookie), 200, 'une simple demande ne déconnecte personne');
  assert.equal((await reset(lastToken(emails), NEW_PASSWORD)).status, 200);
  assert.equal(await access(cookie), 401);
  assert.equal((await login(NEW_PASSWORD)).status, 200);
});

test('un cookie signé sans version, ou d’une autre version, est refusé', async () => {
  const exp = Date.now() + 60_000;
  const { session_version: v } = await db.get('SELECT session_version FROM site_auth');
  assert.equal(await access(`bms_session=${sign({ exp, v })}`), 200);
  for (const payload of [{ exp }, { exp, v: null }, { exp, v: v - 1 }, { exp, v: v + 1 }, { exp, v: String(v) }, { v }]) {
    assert.equal(await access(`bms_session=${sign(payload)}`), 401, JSON.stringify(payload));
  }
});

test('base en erreur : l’accès est refusé', async (t) => {
  t.mock.method(console, 'error', () => {});
  const cookie = session(await login(PASSWORD));
  const without = async (table, check) => {
    await db.run(`ALTER TABLE ${table} RENAME TO indisponible`);
    try { await check(); } finally { await db.run(`ALTER TABLE indisponible RENAME TO ${table}`); }
  };
  await without('site_auth', async () => {
    assert.equal((await call('GET', '/profiles', { cookie })).status, 500);
    const status = await call('GET', '/auth', { cookie });
    assert.equal(status.status, 500);
    assert.notEqual(status.body.authenticated, true);
  });
  await without('auth_limits', async () => {
    const res = await login(PASSWORD);
    assert.equal(res.status, 500);
    assert.equal(res.headers.getSetCookie().length, 0);
  });
  assert.equal(await access(cookie), 200);
});

test('lien de réinitialisation : seule son empreinte est en base', async (t) => {
  const emails = fakeEmails(t);
  await forgot();
  const token = lastToken(emails);
  const row = await db.get('SELECT * FROM site_auth');
  assert.equal(row.reset_token, createHash('sha256').update(token).digest('hex'));
  assert.ok(!JSON.stringify(row).includes(token));
  assert.equal((await reset(row.reset_token, NEW_PASSWORD)).status, 400, 'l’empreinte n’est pas un lien');
  const minutes = (new Date(row.reset_token_expires) - Date.now()) / 60_000;
  assert.ok(minutes > 29 && minutes <= 30);
});

test('lien de réinitialisation : une seule utilisation, même simultanée', async (t) => {
  const emails = fakeEmails(t);
  await forgot();
  const token = lastToken(emails);
  assert.deepEqual(statuses(await times(6, (i) => reset(token, `mot-de-passe-${i}`))), { 200: 1, 400: 5 });
});

test('un ancien lien enregistré tel quel n’est plus accepté', async () => {
  const expires = new Date(Date.now() + 600_000).toISOString();
  await db.run('UPDATE site_auth SET reset_token = ?, reset_token_expires = ?', ['ancien-jeton', expires]);
  assert.equal((await reset('ancien-jeton', NEW_PASSWORD)).status, 400);
});

test('changer le mot de passe annule un lien de réinitialisation en attente', async (t) => {
  const emails = fakeEmails(t);
  const cookie = session(await login(PASSWORD));
  await forgot();
  assert.equal((await change(PASSWORD, NEW_PASSWORD, { cookie })).status, 200);
  assert.equal((await reset(lastToken(emails), 'encore-un-autre')).status, 400);
});
