// Règle la plus importante de l'application : les données d'une personne ne
// sont jamais visibles ni modifiables depuis le profil d'une autre.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { ON_POSTGRES, startApp } from './aide/serveur.js';
import { MODULES, OTHER_PROFILE_TABLES, same } from './aide/modules.js';

const { db, call, createProfile } = await startApp();
let alice, bruno;
before(async () => {
  alice = await createProfile('Alice (fictive)');
  bruno = await createProfile('Bruno (fictif)');
});

for (const m of MODULES) {
  test(`${m.table} : invisible et intouchable depuis un autre profil`, async () => {
    const { body: created } = await call('POST', m.path, { profile: alice, body: m.sample });

    assert.deepEqual((await call('GET', m.path, { profile: bruno })).body, []);
    if (!m.listOnly) assert.equal((await call('GET', `${m.path}/${created.id}`, { profile: bruno })).status, 404);
    assert.equal((await call('PUT', `${m.path}/${created.id}`, { profile: bruno, body: { ...m.sample, ...m.change } })).status, 404);
    await call('DELETE', `${m.path}/${created.id}`, { profile: bruno });

    const { body: rows } = await call('GET', m.path, { profile: alice });
    assert.equal(rows.length, 1, 'la donnée a disparu');
    assert.deepEqual(same(rows[0], m.sample), m.sample, 'la donnée a été modifiée');
  });
}

test('activités et valeurs usuelles : propres à chaque profil', async () => {
  const { body: activity } = await call('POST', '/profile/activities', { profile: alice, body: { activity_type: 'Marche' } });
  await call('PUT', '/blood/references/TSH', { profile: alice, body: { ref_min: 1, ref_max: 2, unit: 'mUI/L' } });

  assert.deepEqual((await call('GET', '/profile/activities', { profile: bruno })).body, []);
  await call('DELETE', `/profile/activities?id=${activity.id}`, { profile: bruno });
  await call('DELETE', '/blood/references/TSH', { profile: bruno });

  const tsh = async (profile) => (await call('GET', '/blood/references', { profile })).body.find((r) => r.marker === 'TSH');
  assert.equal((await tsh(bruno)).source, 'catalog');
  assert.equal((await tsh(alice)).source, 'user');
  assert.equal((await call('GET', '/profile/activities', { profile: alice })).body.length, 1);
});

test("sans profil choisi, ou avec un profil inconnu, l'API refuse", async () => {
  assert.equal((await call('GET', '/appointments')).status, 400);
  assert.equal((await call('GET', '/appointments', { profile: 999999 })).status, 404);
});

test('toute table liée à un profil est couverte par ces tests', async () => {
  const rows = await db.all(ON_POSTGRES
    ? "SELECT table_name AS name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'profile_id'"
    : "SELECT m.name FROM sqlite_master m JOIN pragma_table_info(m.name) c ON c.name = 'profile_id' WHERE m.type = 'table'");
  assert.deepEqual(
    rows.map((r) => r.name).sort(),
    [...MODULES.map((m) => m.table), ...OTHER_PROFILE_TABLES].sort(),
    'nouvelle table : ajoutez-la dans test/aide/modules.js'
  );
});
