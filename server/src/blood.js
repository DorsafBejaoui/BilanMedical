import { Router } from 'express';
import multer from 'multer';
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import db from './db/index.js';
import { CATALOG } from './catalog.js';
import { getInsight } from './insights.js';
import { optionalNumber } from './errors.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 Mo
});

// En dessous de ce nombre de caractères utiles, un PDF est considéré comme un
// scan (image) sans couche de texte exploitable → on bascule sur l'OCR.
const MIN_NATIVE_TEXT_LENGTH = 20;

// L'OCR (tesseract.js, rendu d'image) est désactivé sur le déploiement web
// (Vercel) : modules trop lourds pour une fonction serverless. Import
// dynamique uniquement si activé, pour ne jamais charger ces dépendances
// inutilement.
const OCR_ENABLED = process.env.OCR_ENABLED !== 'false';
async function tryOcr(buffer) {
  if (!OCR_ENABLED) return null;
  const { ocrPdf } = await import('./ocr.js');
  return ocrPdf(buffer);
}

// Récupère un rapport complet avec ses résultats (du profil donné)
async function getTest(id, profileId) {
  const test = await db.get('SELECT * FROM blood_tests WHERE id = ? AND profile_id = ?', [id, profileId]);
  if (!test) return null;
  test.results = await db.all('SELECT * FROM blood_results WHERE blood_test_id = ? ORDER BY theme, marker', [id]);
  return test;
}

// Insère les résultats d'un rapport (validés). `handle` est soit la connexion
// principale, soit le contexte d'une transaction (même interface : .run).
async function insertResults(handle, testId, results = []) {
  for (const r of results) {
    if (!r || r.marker == null || r.value === '' || r.value == null) continue;
    await handle.run(
      `INSERT INTO blood_results (blood_test_id, theme, marker, value, unit, ref_min, ref_max)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        testId,
        r.theme || 'Autre',
        r.marker,
        optionalNumber(r.value, r.marker),
        r.unit || null,
        optionalNumber(r.ref_min, `${r.marker} (ref. min)`),
        optionalNumber(r.ref_max, `${r.marker} (ref. max)`),
      ]
    );
  }
}

export function statusOf(value, min, max) {
  if (min != null && value < min) return 'bas';
  if (max != null && value > max) return 'eleve';
  return 'normal';
}

// Charge les valeurs usuelles personnalisées (priorité maximale) du profil donné
async function getUserRefs(profileId) {
  const map = new Map();
  for (const r of await db.all('SELECT * FROM marker_references WHERE profile_id = ?', [profileId])) map.set(r.marker, r);
  return map;
}

// Construit le résumé par thème (réutilisé par /summary et le tableau de bord)
export async function getSummary(profileId) {
  const userRefs = await getUserRefs(profileId);
  const rows = await db.all(
    `SELECT br.theme, br.marker, br.unit, br.ref_min, br.ref_max, br.value, bt.date
     FROM blood_results br
     JOIN blood_tests bt ON bt.id = br.blood_test_id
     WHERE bt.profile_id = ?
     ORDER BY br.theme, br.marker, bt.date ASC`,
    [profileId]
  );

  const themes = new Map();
  for (const r of rows) {
    if (!themes.has(r.theme)) themes.set(r.theme, new Map());
    const markers = themes.get(r.theme);
    if (!markers.has(r.marker)) {
      markers.set(r.marker, { marker: r.marker, unit: r.unit, ref_min: r.ref_min, ref_max: r.ref_max, history: [] });
    }
    const m = markers.get(r.marker);
    m.history.push({ date: r.date, value: r.value });
    // ref du bilan (PDF/saisie) uniquement si pas de valeur personnalisée
    if (!userRefs.has(r.marker)) {
      m.unit = r.unit;
      m.ref_min = r.ref_min;
      m.ref_max = r.ref_max;
    }
  }

  return [...themes.entries()].map(([theme, markers]) => ({
    theme,
    markers: [...markers.values()].map((m) => {
      const uRef = userRefs.get(m.marker);
      const ref_min = uRef ? uRef.ref_min : m.ref_min;
      const ref_max = uRef ? uRef.ref_max : m.ref_max;
      const unit = (uRef && uRef.unit) ? uRef.unit : m.unit;
      const last = m.history[m.history.length - 1];
      const prev = m.history.length > 1 ? m.history[m.history.length - 2] : null;
      return {
        ...m,
        ref_min, ref_max, unit,
        userDefinedRef: !!uRef,
        last,
        status: statusOf(last.value, ref_min, ref_max),
        trend: prev ? Math.sign(last.value - prev.value) : 0,
      };
    }),
  }));
}

// Liste à plat des marqueurs hors plage (dernière valeur), pour le tableau de bord
export async function outOfRangeMarkers(profileId) {
  const summary = await getSummary(profileId);
  return summary.flatMap((g) =>
    g.markers
      .filter((m) => m.status !== 'normal')
      .map((m) => ({
        theme: g.theme,
        marker: m.marker,
        value: m.last.value,
        date: m.last.date,
        unit: m.unit,
        status: m.status,
        ref_min: m.ref_min,
        ref_max: m.ref_max,
        insight: getInsight(m.marker, m.status),
      }))
  );
}

// --- Extraction depuis un PDF de laboratoire -------------------------------

const normalize = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Génère des variantes de nom : "ASAT (TGO)" -> ["ASAT (TGO)", "ASAT", "TGO"]
function aliasesFor(marker) {
  const name = marker.name;
  const set = new Set([name]);
  const before = name.split('(')[0].trim();
  if (before.length >= 2) set.add(before);
  const inside = name.match(/\(([^)]+)\)/);
  if (inside && inside[1].trim().length >= 2) set.add(inside[1].trim());
  for (const a of marker.aliases || []) if (a && a.trim().length >= 2) set.add(a.trim());
  // Alias les plus longs d'abord : on privilégie une correspondance précise
  return [...set].sort((a, b) => b.length - a.length);
}

const toNum = (s) => parseFloat(s.replace(',', '.'));

// Un nombre « autonome » : non collé à une lettre ou un autre chiffre,
// pour ne pas confondre le « 1 » de HbA1c, le « 4 » de T4, etc. avec une valeur.
const NUM = '(?<![\\p{L}\\d])(\\d+(?:[.,]\\d+)?)(?![\\p{L}\\d])';
const RANGE_RE = new RegExp(`${NUM}\\s*(?:-|–|a|à)\\s*(\\d+(?:[.,]\\d+)?)`, 'u');
const LT_RE = new RegExp(`(?:<|inf(?:erieur)?\\.?\\s*a?)\\s*${NUM}`, 'u');
const GT_RE = new RegExp(`(?:>|sup(?:erieur)?\\.?\\s*a?)\\s*${NUM}`, 'u');
const FIRST_NUM_RE = new RegExp(NUM, 'u');

// Lit un intervalle de référence dans un fragment de texte (normalisé).
// Gère : "0.40 - 4.00", "0,40 à 4,00", "< 5", "inf à 5", "> 0.4", "sup à 0.4".
function parseRange(seg) {
  let m = seg.match(RANGE_RE);
  if (m) return { ref_min: toNum(m[1]), ref_max: toNum(m[2]) };
  m = seg.match(LT_RE);
  if (m) return { ref_min: null, ref_max: toNum(m[1]) };
  m = seg.match(GT_RE);
  if (m) return { ref_min: toNum(m[1]), ref_max: null };
  return null;
}

function extractFromText(text) {
  const flat = text.replace(/ /g, ' ');
  // Date du prélèvement (premier format jj/mm/aaaa rencontré)
  let date = null;
  const dm = flat.match(/(\d{2})[\/.\-](\d{2})[\/.\-](\d{4})/);
  if (dm) date = `${dm[3]}-${dm[2]}-${dm[1]}`;

  // Liste à plat des marqueurs, triés par longueur d'alias décroissante :
  // les noms les plus spécifiques (ex : « hémoglobine glyquée ») sont traités
  // avant les plus courts (ex : « hémoglobine ») pour éviter les collisions.
  const all = [];
  for (const theme of CATALOG) {
    for (const marker of theme.markers) {
      const aliases = aliasesFor(marker);
      all.push({ theme: theme.theme, marker, aliases, maxLen: aliases[0]?.length || 0 });
    }
  }
  all.sort((a, b) => b.maxLen - a.maxLen);

  // Texte de travail : chaque correspondance utilisée est « masquée » (nom +
  // valeur + référence), pour qu'un marqueur au nom plus court ne réutilise
  // pas la même valeur. On ne masque PAS le reste de la ligne : plusieurs
  // marqueurs sont parfois regroupés sur une même ligne par l'extraction PDF.
  let work = normalize(flat);
  const found = new Map();
  for (const { theme, marker, aliases } of all) {
    let matched = null;
    for (const alias of aliases) {
      if (matched) break;
      const esc = normalize(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const nameRe = new RegExp(`\\b${esc}\\b`, 'g');

      // On essaie toutes les occurrences du nom, pas seulement la première :
      // une mention sans valeur (légende, titre de colonne…) ne doit pas
      // empêcher de trouver le résultat réel plus loin dans le texte.
      let nm;
      while ((nm = nameRe.exec(work))) {
        const start = nm.index;
        const nameEnd = start + nm[0].length;
        const lineEnd = (() => {
          const nl = work.indexOf('\n', start);
          return nl === -1 ? work.length : nl;
        })();
        const afterName = work.slice(nameEnd, lineEnd);

        // La valeur usuelle est étiquetée "N:" → on sépare valeur (avant) et référence (après)
        const nIdx = afterName.search(/\bn\s*:/);
        const valuePart = nIdx >= 0 ? afterName.slice(0, nIdx) : afterName;
        const refPart = nIdx >= 0 ? afterName.slice(nIdx) : afterName;

        const vm = valuePart.match(FIRST_NUM_RE); // 1ère valeur autonome après le nom
        if (!vm) continue; // cette occurrence n'a pas de valeur exploitable → occurrence suivante

        const ref = parseRange(refPart); // référence "N:" si présente, sinon plage de la ligne

        // Ne masque que ce qui vient d'être consommé (nom + valeur + référence
        // éventuelle), pas toute la ligne : un autre marqueur peut suivre.
        let consumedEnd = nameEnd + vm.index + vm[0].length;
        if (nIdx >= 0) {
          const refMatch = refPart.match(RANGE_RE) || refPart.match(LT_RE) || refPart.match(GT_RE);
          if (refMatch) consumedEnd = Math.max(consumedEnd, nameEnd + nIdx + refMatch.index + refMatch[0].length);
        }

        matched = {
          result: {
            theme, marker: marker.name, value: toNum(vm[1]),
            unit: marker.unit,
            // Référence lue sur le bilan, sinon repli sur le catalogue
            ref_min: ref ? ref.ref_min : marker.min,
            ref_max: ref ? ref.ref_max : marker.max,
          },
          start,
          consumedEnd,
        };
        break;
      }
    }
    if (matched) {
      found.set(marker.name, matched.result);
      const { start, consumedEnd } = matched;
      work = work.slice(0, start) + ' '.repeat(consumedEnd - start) + work.slice(consumedEnd);
    }
  }

  // Restitue les résultats dans l'ordre du catalogue
  const results = [];
  for (const theme of CATALOG) {
    for (const marker of theme.markers) {
      if (found.has(marker.name)) results.push(found.get(marker.name));
    }
  }
  return { date, results };
}

// --- Routes ----------------------------------------------------------------

router.get('/catalog', (req, res) => res.json(CATALOG));

router.get('/tests', async (req, res) => {
  const tests = await db.all('SELECT * FROM blood_tests WHERE profile_id = ? ORDER BY date DESC', [req.profileId]);
  // Une seule requête pour tous les bilans (et non une par bilan) : sur le web,
  // chaque requête est un aller-retour vers la base.
  const results = await db.all(
    `SELECT br.* FROM blood_results br JOIN blood_tests bt ON bt.id = br.blood_test_id
     WHERE bt.profile_id = ? ORDER BY br.theme, br.marker`,
    [req.profileId]
  );
  const byTest = new Map(tests.map((t) => [t.id, []]));
  for (const r of results) byTest.get(r.blood_test_id)?.push(r);
  for (const t of tests) t.results = byTest.get(t.id);
  res.json(tests);
});

router.post('/tests', async (req, res) => {
  const { date, lab, doctor, notes, results } = req.body;
  if (!date) return res.status(400).json({ error: 'La date est obligatoire' });
  const testId = await db.transaction(async (tx) => {
    const info = await tx.run(
      'INSERT INTO blood_tests (date, lab, doctor, notes, profile_id) VALUES (?, ?, ?, ?, ?)',
      [date, lab || null, doctor || null, notes || null, req.profileId]
    );
    await insertResults(tx, info.lastInsertRowid, results);
    return info.lastInsertRowid;
  });
  res.status(201).json(await getTest(testId, req.profileId));
});

router.put('/tests/:id', async (req, res) => {
  const existing = await db.get('SELECT id FROM blood_tests WHERE id = ? AND profile_id = ?', [req.params.id, req.profileId]);
  if (!existing) return res.status(404).json({ error: 'Introuvable' });
  const { date, lab, doctor, notes, results } = req.body;
  await db.transaction(async (tx) => {
    await tx.run(
      'UPDATE blood_tests SET date = ?, lab = ?, doctor = ?, notes = ? WHERE id = ?',
      [date, lab || null, doctor || null, notes || null, req.params.id]
    );
    await tx.run('DELETE FROM blood_results WHERE blood_test_id = ?', [req.params.id]);
    await insertResults(tx, req.params.id, results);
  });
  res.json(await getTest(req.params.id, req.profileId));
});

router.delete('/tests/:id', async (req, res) => {
  const info = await db.run('DELETE FROM blood_tests WHERE id = ? AND profile_id = ?', [req.params.id, req.profileId]);
  if (info.changes === 0) return res.status(404).json({ error: 'Introuvable' });
  res.status(204).end();
});

router.get('/summary', async (req, res) => res.json(await getSummary(req.profileId)));

// --- Valeurs usuelles personnalisées ---------------------------------------

// Renvoie la liste fusionnée catalogue + overrides utilisateur
router.get('/references', async (req, res) => {
  const userRefs = await getUserRefs(req.profileId);
  const merged = [];
  for (const theme of CATALOG) {
    for (const m of theme.markers) {
      const u = userRefs.get(m.name);
      merged.push({
        marker: m.name,
        theme: theme.theme,
        unit: u ? (u.unit ?? m.unit) : m.unit,
        ref_min: u ? u.ref_min : m.min,
        ref_max: u ? u.ref_max : m.max,
        catalog_min: m.min,
        catalog_max: m.max,
        catalog_unit: m.unit,
        source: u ? 'user' : 'catalog',
      });
    }
  }
  res.json(merged);
});

router.put('/references/:marker', async (req, res) => {
  const { marker } = req.params; // déjà décodé par Express
  const { unit, ref_min, ref_max, theme } = req.body;
  await db.run(
    `INSERT INTO marker_references (profile_id, marker, theme, unit, ref_min, ref_max, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(profile_id, marker) DO UPDATE SET
       theme = excluded.theme, unit = excluded.unit,
       ref_min = excluded.ref_min, ref_max = excluded.ref_max,
       updated_at = excluded.updated_at`,
    [
      req.profileId,
      marker,
      theme || null,
      unit || null,
      optionalNumber(ref_min, 'min'),
      optionalNumber(ref_max, 'max'),
      new Date().toISOString(),
    ]
  );
  res.json({ ok: true });
});

router.delete('/references/:marker', async (req, res) => {
  await db.run(
    'DELETE FROM marker_references WHERE marker = ? AND profile_id = ?',
    [req.params.marker, req.profileId]
  );
  res.status(204).end();
});

// Import CSV : Marqueur;Min;Max;Unité  (en-tête requis, séparateur ; ou ,)
router.post('/references/import', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Aucun fichier reçu' });
  const text = req.file.buffer.toString('utf-8');
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return res.status(422).json({ error: 'Fichier vide ou sans en-tête' });

  const sep = lines[0].includes(';') ? ';' : ',';
  const header = lines[0].split(sep).map(h => h.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  const iMarker = header.findIndex(h => h.includes('marqueur') || h.includes('marker'));
  const iMin    = header.findIndex(h => h === 'min');
  const iMax    = header.findIndex(h => h === 'max');
  const iUnit   = header.findIndex(h => h.includes('unit'));
  if (iMarker < 0) return res.status(422).json({ error: "Colonne 'Marqueur' introuvable dans l'en-tête" });

  // Index catalogue pour retrouver thème et valeurs par défaut
  const catIndex = new Map();
  for (const theme of CATALOG) for (const m of theme.markers) catIndex.set(m.name, { theme: theme.theme, ...m });

  const toNumCsv = (s) => { if (!s) return null; const n = parseFloat(s.replace(',', '.')); return isNaN(n) ? null : n; };

  let count = 0;
  const errors = [];
  await db.transaction(async (tx) => {
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(sep).map(c => c.trim());
      const marker = cols[iMarker];
      if (!marker) continue;
      const cat = catIndex.get(marker);
      const ref_min = iMin >= 0 ? toNumCsv(cols[iMin]) : null;
      const ref_max = iMax >= 0 ? toNumCsv(cols[iMax]) : null;
      const unit    = iUnit >= 0 ? (cols[iUnit] || null) : (cat ? cat.unit : null);
      if (ref_min === null && ref_max === null) { errors.push(`Ligne ${i + 1} (${marker}) : aucune valeur min/max`); continue; }
      await tx.run(
        `INSERT INTO marker_references (profile_id, marker, theme, unit, ref_min, ref_max, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(profile_id, marker) DO UPDATE SET
           theme = excluded.theme, unit = excluded.unit,
           ref_min = excluded.ref_min, ref_max = excluded.ref_max,
           updated_at = excluded.updated_at`,
        [req.profileId, marker, cat ? cat.theme : null, unit, ref_min, ref_max, new Date().toISOString()]
      );
      count++;
    }
  });
  res.json({ imported: count, errors });
});

// Import d'un PDF de laboratoire : renvoie un brouillon (date + résultats détectés)
router.post('/import', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Aucun fichier reçu' });

  let text = '';
  try {
    const data = await pdfParse(req.file.buffer);
    text = (data.text || '').trim();
  } catch {
    // Structure PDF non conforme pour pdf-parse : on retente via l'OCR ci-dessous.
  }

  let ocr = false;

  // Aucun texte natif exploitable détecté : le PDF est probablement un scan
  // papier (ou illisible par pdf-parse) → on tente une reconnaissance de
  // caractères (OCR) sur chaque page.
  if (text.replace(/\s+/g, '').length < MIN_NATIVE_TEXT_LENGTH) {
    try {
      const result = await tryOcr(req.file.buffer);
      if (result?.text) { text = result.text; ocr = true; }
    } catch { /* on retombe sur le texte natif (éventuellement vide) si l'OCR échoue */ }
  }

  if (!text) {
    return res.status(400).json({
      error: OCR_ENABLED
        ? 'PDF illisible ou protégé (même après OCR)'
        : "PDF illisible : il s'agit probablement d'un scan. L'OCR n'est pas disponible sur cette version web — importez-le depuis l'application locale, ou saisissez les valeurs manuellement.",
    });
  }

  const draft = extractFromText(text);
  res.json({ ...draft, source: req.file.originalname, ocr });
});

export default router;
