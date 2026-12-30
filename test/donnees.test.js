// Ce qui est saisi doit être retrouvé à l'identique, en local comme sur le site.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { ON_POSTGRES, startApp } from './aide/serveur.js';
import { MODULES, same } from './aide/modules.js';

const { db, call, createProfile } = await startApp();
let profile;
before(async () => { profile = await createProfile('Profil fictif'); });

for (const m of MODULES) {
  test(`${m.table} : créer, relire, modifier, supprimer`, async () => {
    const read = async () => (await call('GET', m.path, { profile })).body;

    const created = await call('POST', m.path, { profile, body: m.sample });
    assert.equal(created.status, 201);
    assert.deepEqual(same((await read())[0], m.sample), m.sample);

    const expected = { ...m.sample, ...m.change };
    const updated = await call('PUT', `${m.path}/${created.body.id}`, { profile, body: m.fullUpdate ? expected : m.change });
    assert.equal(updated.status, 200);
    assert.deepEqual(same((await read())[0], expected), expected);

    assert.equal((await call('DELETE', `${m.path}/${created.body.id}`, { profile })).status, 204);
    assert.deepEqual(await read(), []);
  });
}

test('radiologie : un long texte de compte rendu est gardé en entier', async () => {
  const pdf_text = 'Compte rendu inventé, sans anomalie. '.repeat(10_000);
  const { status, body } = await call('POST', '/radiology', { profile, body: { date: '2026-02-01', pdf_text } });
  assert.equal(status, 201);
  const { body: read } = await call('GET', `/radiology/${body.id}`, { profile });
  assert.equal(read.pdf_text, pdf_text);
  await call('DELETE', `/radiology/${body.id}`, { profile });
});

test('profil : modifier ses informations', async () => {
  const infos = { sex: 'F', birth_date: '1980-01-01', height_cm: 165.5, weight_kg: 60.2, smoker: 1, family_history: 'Inventé' };
  assert.deepEqual(same((await call('PUT', '/profile', { profile, body: infos })).body, infos), infos);
  assert.equal((await call('GET', '/synthesis', { profile })).status, 200);
});

test('tableau de bord : les compteurs sont des nombres exacts', async () => {
  const other = await createProfile('Compteurs');
  await call('POST', '/appointments', { profile: other, body: { title: 'Futur', starts_at: '2099-01-01T10:00' } });
  const { body } = await call('GET', '/stats', { profile: other });
  assert.deepEqual(body.counts, { blood_tests: 0, radiology: 0, appointments: 1, summaries: 0, medications: 0 });
  assert.equal(body.nextAppointment.title, 'Futur');
});

test('valeurs usuelles : la valeur personnelle remplace celle du bilan', async () => {
  const { body: report } = await call('POST', '/blood/tests', {
    profile, body: { date: '2026-03-01', results: [{ theme: 'Thyroïde', marker: 'TSH', value: 3, unit: 'mUI/L', ref_min: 0.4, ref_max: 4 }] },
  });
  const status = async () => (await call('GET', '/blood/summary', { profile })).body[0].markers[0].status;
  assert.equal(await status(), 'normal');

  const saved = await call('PUT', '/blood/references/TSH', { profile, body: { theme: 'Thyroïde', unit: 'mUI/L', ref_min: 0.4, ref_max: 2 } });
  assert.equal(saved.status, 200);
  assert.equal(await status(), 'eleve');

  await call('DELETE', '/blood/references/TSH', { profile });
  assert.equal(await status(), 'normal');
  await call('DELETE', `/blood/tests/${report.id}`, { profile });
});

test('valeurs usuelles : un marqueur contenant « % » ou « / » est accepté', async () => {
  for (const marker of ['Lymphocytes %', 'Rapport A/B']) {
    const path = `/blood/references/${encodeURIComponent(marker)}`;
    assert.equal((await call('PUT', path, { profile, body: { ref_min: 1, ref_max: 2 } })).status, 200, marker);
    assert.ok(await db.get('SELECT marker FROM marker_references WHERE marker = ?', [marker]), marker);
    assert.equal((await call('DELETE', path, { profile })).status, 204, marker);
  }
});

test('valeurs usuelles : import CSV avec virgules décimales', async () => {
  const content = 'Marqueur;Min;Max;Unité\nTSH;0,5;3,5;mUI/L\nLDL;;1,3;g/L\nCPK;;;UI/L\n';
  const { body } = await call('POST', '/blood/references/import', { profile, file: { name: 'valeurs.csv', content } });
  assert.equal(body.imported, 2);
  assert.equal(body.errors.length, 1);
  const tsh = (await call('GET', '/blood/references', { profile })).body.find((r) => r.marker === 'TSH');
  assert.deepEqual([tsh.ref_min, tsh.ref_max, tsh.source], [0.5, 3.5, 'user']);
});

test("bilan sanguin refusé : rien n'est enregistré à moitié", async () => {
  const results = [{ marker: 'TSH', value: 2 }, { marker: 'LDL', value: 'pas un nombre' }];
  const { status, body } = await call('POST', '/blood/tests', { profile, body: { date: '2026-04-01', results } });
  assert.equal(status, 400);
  assert.match(body.error, /LDL/);
  assert.deepEqual((await call('GET', '/blood/tests', { profile })).body, []);
});

test('une erreur donne toujours une réponse lisible', async () => {
  for (const [method, path, options, expected] of [
    ['GET', '/nexiste-pas', { profile }, [404]],
    ['GET', '/nexiste/pas/du/tout', { profile }, [404]],
    ['POST', '/appointments', { profile, body: '{ pas du JSON' }, [400]],
    ['POST', '/appointments', { profile, body: { doctor: 'sans titre ni date' } }, [400, 500]],
  ]) {
    const res = await call(method, path, options);
    assert.ok(expected.includes(res.status), `${path} : ${res.status}`);
    assert.equal(typeof res.body.error, 'string', path);
  }
});

test('sauvegarde : contient toutes les tables, sauf celles de la connexion au site', async () => {
  const { status, body } = await call('GET', '/export');
  assert.equal(status, 200);
  const tables = (await db.all(ON_POSTGRES
    ? "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public'"
    : "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map((t) => t.name);
  assert.deepEqual(
    Object.keys(body.data).sort(),
    tables.filter((t) => !['site_auth', 'auth_limits'].includes(t)).sort(),
    'nouvelle table : ajoutez-la dans server/src/exportData.js'
  );
  assert.ok(body.data.profiles.some((p) => p.id === profile));
});
