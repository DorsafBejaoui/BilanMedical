// Lecture des PDF de laboratoire et de radiologie, avec des PDF inventés.
// Un défaut d'extraction trouvé sur un vrai PDF se rejoue ici avec un texte
// FABRIQUÉ de même forme : jamais avec le vrai compte rendu (dépôt public).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './aide/serveur.js';
import { fakePdf } from './aide/pdf.js';

const { call, createProfile } = await startApp();
let profile;
before(async () => { profile = await createProfile('Profil fictif'); });

const importPdf = (path, lines) => call('POST', path, { profile, file: { name: 'fictif.pdf', content: fakePdf(lines) } });
async function extract(lines) {
  const { status, body } = await importPdf('/blood/import', lines);
  assert.equal(status, 200, body?.error);
  return { ...body, by: Object.fromEntries(body.results.map((r) => [r.marker, r])) };
}

test('date, valeurs à virgule et valeurs usuelles « N: »', async () => {
  const { date, by } = await extract([
    'Laboratoire fictif - Prélèvement du 01/02/2026',
    'TSH 2,5 mUI/L N: 0,40 - 4,00',
    'LDL 1,2 g/L N: < 1,6',
  ]);
  assert.equal(date, '2026-02-01');
  assert.deepEqual([by.TSH.value, by.TSH.ref_min, by.TSH.ref_max], [2.5, 0.4, 4]);
  assert.deepEqual([by.LDL.value, by.LDL.ref_min, by.LDL.ref_max], [1.2, null, 1.6]);
});

test('une légende sans valeur ne cache pas le résultat placé plus loin', async () => {
  const { by } = await extract(['Bilan inventé pour les tests', 'CPK = créatine phosphokinase', 'CPK 120 U/L N: 30 - 200']);
  assert.equal(by.CPK.value, 120);
});

test('deux marqueurs sur la même ligne sont lus séparément', async () => {
  const { by } = await extract(['Bilan inventé pour les tests', 'CPK 120 U/L N: 30 - 200 TSH 2,5 mUI/L N: 0,40 - 4,00']);
  assert.equal(by.CPK.value, 120);
  assert.equal(by.TSH.value, 2.5);
});

test('un texte sans marqueur connu ne produit aucun résultat', async () => {
  assert.deepEqual((await extract(['Courrier inventé du 03/02/2026, page 1 sur 2, sans analyse.'])).results, []);
});

test('radiologie : le texte du PDF est renvoyé', async () => {
  const { status, body } = await importPdf('/radiology/import', ['Radiographie inventée de la main droite', 'Conclusion : aspect normal']);
  assert.equal(status, 200);
  assert.match(body.pdf_text, /Conclusion : aspect normal/);
});

test('PDF scanné (sans texte) ou fichier abîmé : message clair', async () => {
  for (const path of ['/blood/import', '/radiology/import']) {
    for (const content of [fakePdf([]), 'ceci n’est pas un PDF']) {
      const res = await call('POST', path, { profile, file: { name: 'scan.pdf', content } });
      assert.ok([400, 422].includes(res.status), `${path} : ${res.status}`);
      assert.match(res.body.error, /PDF/);
    }
  }
});
