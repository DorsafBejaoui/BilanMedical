import express from 'express';
import cors from 'cors';
import { apiNotFound, errorHandler } from './errors.js';
import multer from 'multer';
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';
import db from './db/index.js';
import { crudRouter } from './crud.js';
import bloodRouter, { outOfRangeMarkers } from './blood.js';
import profilesRouter from './profiles.js';
import { buildSynthesis } from './synthesis.js';
import { buildContext } from './context.js';
import { annotateReport, annotateReports } from './reportSummary.js';
import { exportData } from './exportData.js';
import authRouter, { requireSession } from './auth.js';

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

const __dirname = dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';
// Vercel définit automatiquement cette variable (build et exécution) :
// sert à distinguer « production Electron » (sert les fichiers statiques et
// écoute un port) de « production web » (Vercel gère ça lui-même).
const isVercel = !!process.env.VERCEL;

const app = express();
if (!isProd) app.use(cors());   // CORS inutile en prod (même origine localhost)
// Limite relevée : le texte extrait d'un PDF de rapport médical peut dépasser
// la limite par défaut d'Express (100 Ko), ce qui ferait échouer silencieusement
// l'enregistrement d'un rapport un peu long.
app.use(express.json({ limit: '15mb' }));

// Authentification de l'application web (compte familial unique) : jamais
// de session requise pour appeler /api/auth lui-même (c'est par là qu'on se
// connecte), ni pour le petit health-check.
app.use('/api/auth', authRouter);
app.get('/api/health', (req, res) => res.json({ ok: true, authRequired: isVercel }));

// Sur le déploiement web uniquement, toute autre route /api/* exige une
// session valide (cookie posé par /api/auth). L'app locale (Electron)
// n'a pas cette contrainte — aucun login n'y est demandé.
if (isVercel) {
  app.use('/api', requireSession);
}

// Gestion des profils (liste, création, suppression) — pas de profil requis,
// c'est elle qui permet justement d'en choisir un.
app.use('/api/profiles', profilesRouter);

// Sauvegarde complète (tous les profils) : sur le web, session déjà exigée ci-dessus.
app.get('/api/export', exportData);

// Pour le reste des routes /api, un profil actif est requis (en-tête
// X-Profile-Id), afin que chaque membre du foyer ait son propre suivi.
// Limité à /api pour ne jamais intercepter le service des fichiers statiques
// du client (production) ni le fallback SPA.
app.use('/api', async (req, res, next) => {
  const id = parseInt(req.header('X-Profile-Id'), 10);
  if (!id) return res.status(400).json({ error: 'Aucun profil sélectionné' });
  const exists = await db.get('SELECT id FROM profiles WHERE id = ?', [id]);
  if (!exists) return res.status(404).json({ error: 'Profil introuvable' });
  req.profileId = id;
  next();
});

// Modules CRUD
app.use(
  '/api/measurements',
  crudRouter('measurements', ['type', 'value', 'value2', 'unit', 'measured_at', 'notes'], 'measured_at DESC')
);
app.use(
  '/api/bilans',
  crudRouter('bilans', ['title', 'category', 'date', 'doctor', 'results', 'conclusion', 'notes'], 'date DESC')
);
app.use(
  '/api/appointments',
  crudRouter('appointments', ['title', 'doctor', 'specialty', 'location', 'starts_at', 'status', 'notes'], 'starts_at DESC')
);
app.use(
  '/api/summaries',
  crudRouter('summaries', ['title', 'date', 'content', 'tags'], 'date DESC')
);
app.use(
  '/api/medications',
  crudRouter('medications', ['theme', 'name', 'start_date', 'end_date', 'duration', 'duration_value', 'duration_unit', 'periodicity', 'dosage', 'notes'], 'start_date DESC')
);
app.use('/api/blood', bloodRouter);

// Statistiques pour le tableau de bord (du profil courant)
app.get('/api/stats', async (req, res) => {
  // Number() : Postgres renvoie les COUNT sous forme de texte.
  const count = async (t) => Number((await db.get(`SELECT COUNT(*) AS n FROM ${t} WHERE profile_id = ?`, [req.profileId])).n);
  // "now" calculée côté application (et non via une fonction SQL) pour rester
  // portable entre SQLite (local) et Postgres (web) ; même format que starts_at.
  const nextAppointment = await db.get(
    `SELECT * FROM appointments WHERE profile_id = ? AND starts_at >= ? AND status = 'a_venir' ORDER BY starts_at ASC LIMIT 1`,
    [req.profileId, new Date().toISOString()]
  );
  const lastRadiology = await db.get(
    `SELECT * FROM radiology_reports WHERE profile_id = ? ORDER BY date DESC LIMIT 1`,
    [req.profileId]
  );
  res.json({
    counts: {
      blood_tests: await count('blood_tests'),
      radiology: await count('radiology_reports'),
      appointments: await count('appointments'),
      summaries: await count('summaries'),
      medications: await count('medications'),
    },
    nextAppointment: nextAppointment || null,
    lastRadiology: lastRadiology || null,
    outOfRange: await outOfRangeMarkers(req.profileId),
  });
});

// Série temporelle d'un type de mesure (pour les graphiques)
app.get('/api/measurements/series/:type', async (req, res) => {
  const rows = await db.all(
    `SELECT id, value, value2, unit, measured_at FROM measurements WHERE profile_id = ? AND type = ? ORDER BY measured_at ASC`,
    [req.profileId, req.params.type]
  );
  res.json(rows);
});

// Profil courant (info personnelles du profil actif)
const PROFILE_FIELDS = [
  'name', 'avatar', 'color', 'sex', 'birth_date', 'height_cm', 'weight_kg', 'smoker',
  'family_history', 'notes', 'last_mammography', 'last_cervical', 'last_colorectal',
];

app.get('/api/profile', async (req, res) => {
  res.json(await db.get('SELECT * FROM profiles WHERE id = ?', [req.profileId]));
});

app.put('/api/profile', async (req, res) => {
  const data = {};
  for (const f of PROFILE_FIELDS) {
    if (req.body[f] !== undefined) data[f] = req.body[f] === '' ? null : req.body[f];
  }
  if (data.smoker !== undefined) data.smoker = data.smoker ? 1 : 0;
  const cols = Object.keys(data);
  if (cols.length) {
    await db.run(
      `UPDATE profiles SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      [...cols.map((c) => data[c]), req.profileId]
    );
  }
  res.json(await db.get('SELECT * FROM profiles WHERE id = ?', [req.profileId]));
});

// Synthèse santé : profil + dépistages + marqueurs hors plage
app.get('/api/synthesis', async (req, res) => {
  const profile = await db.get('SELECT * FROM profiles WHERE id = ?', [req.profileId]);
  if (!profile.weight_kg) {
    const w = await db.get(`SELECT value FROM measurements WHERE profile_id = ? AND type = 'poids' ORDER BY measured_at DESC LIMIT 1`, [req.profileId]);
    if (w) profile.weight_kg = w.value;
  }
  profile.activities = await db.all('SELECT * FROM profile_activities WHERE profile_id = ? ORDER BY created_at ASC', [req.profileId]);
  const summaries = await db.all('SELECT title, content, tags, date FROM summaries WHERE profile_id = ?', [req.profileId]);
  const medications = await db.all('SELECT name, theme, notes FROM medications WHERE profile_id = ?', [req.profileId]);
  const context = buildContext(summaries, medications);
  res.json(buildSynthesis(profile, await outOfRangeMarkers(req.profileId), context));
});

// Activités physiques (liste, ajout, suppression)
app.get('/api/profile/activities', async (req, res) => {
  res.json(await db.all('SELECT * FROM profile_activities WHERE profile_id = ? ORDER BY created_at ASC', [req.profileId]));
});

app.post('/api/profile/activities', async (req, res) => {
  const { activity_type, frequency, duration } = req.body;
  if (!activity_type) return res.status(400).json({ error: 'Type requis' });
  const r = await db.run(
    'INSERT INTO profile_activities (activity_type, frequency, duration, profile_id) VALUES (?, ?, ?, ?)',
    [activity_type, frequency || null, duration || null, req.profileId]
  );
  res.status(201).json(await db.get('SELECT * FROM profile_activities WHERE id = ?', [r.lastInsertRowid]));
});

app.delete('/api/profile/activities', async (req, res) => {
  await db.run('DELETE FROM profile_activities WHERE id = ? AND profile_id = ?', [req.query.id, req.profileId]);
  res.status(204).end();
});

// Rapports de radiologie
const radioUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const RADIO_FIELDS = ['date', 'exam_type', 'body_part', 'doctor', 'facility', 'conclusion', 'notes', 'pdf_text', 'filename'];

app.get('/api/radiology', async (req, res) => {
  const rows = await db.all('SELECT * FROM radiology_reports WHERE profile_id = ? ORDER BY date DESC', [req.profileId]);
  res.json(annotateReports(rows));
});

app.get('/api/radiology/:id', async (req, res) => {
  const row = await db.get('SELECT * FROM radiology_reports WHERE id = ? AND profile_id = ?', [req.params.id, req.profileId]);
  if (!row) return res.status(404).json({ error: 'Rapport introuvable' });
  res.json(annotateReport(row));
});

app.post('/api/radiology', async (req, res) => {
  const data = {};
  for (const f of RADIO_FIELDS) if (req.body[f] !== undefined) data[f] = req.body[f] || null;
  if (!data.date) return res.status(400).json({ error: 'La date est requise' });
  data.profile_id = req.profileId;
  const cols = Object.keys(data);
  const row = await db.run(
    `INSERT INTO radiology_reports (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    cols.map((c) => data[c])
  );
  res.status(201).json(annotateReport(await db.get('SELECT * FROM radiology_reports WHERE id = ?', [row.lastInsertRowid])));
});

app.put('/api/radiology/:id', async (req, res) => {
  const data = {};
  for (const f of RADIO_FIELDS) if (req.body[f] !== undefined) data[f] = req.body[f] || null;
  const cols = Object.keys(data);
  if (!cols.length) return res.status(400).json({ error: 'Rien à mettre à jour' });
  await db.run(
    `UPDATE radiology_reports SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ? AND profile_id = ?`,
    [...cols.map((c) => data[c]), req.params.id, req.profileId]
  );
  const row = await db.get('SELECT * FROM radiology_reports WHERE id = ? AND profile_id = ?', [req.params.id, req.profileId]);
  if (!row) return res.status(404).json({ error: 'Rapport introuvable' });
  res.json(annotateReport(row));
});

app.delete('/api/radiology/:id', async (req, res) => {
  await db.run('DELETE FROM radiology_reports WHERE id = ? AND profile_id = ?', [req.params.id, req.profileId]);
  res.status(204).end();
});

app.post('/api/radiology/import', radioUpload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Aucun fichier fourni' });

  let text = '';
  try {
    const parsed = await pdfParse(req.file.buffer);
    text = (parsed.text || '').trim();
  } catch {
    // Structure PDF non conforme pour pdf-parse : on retente via l'OCR ci-dessous
    // (le rendu image + Tesseract est plus tolérant que l'extraction de texte natif).
  }

  let ocr = false;
  let ocrInfo = null;

  // Aucun texte natif exploitable détecté : le PDF est probablement un scan
  // papier (ou illisible par pdf-parse) → on tente une reconnaissance de
  // caractères (OCR) sur chaque page.
  if (text.replace(/\s+/g, '').length < MIN_NATIVE_TEXT_LENGTH) {
    try {
      const result = await tryOcr(req.file.buffer);
      if (result?.text) {
        text = result.text;
        ocr = true;
        ocrInfo = { pageCount: result.pageCount, pagesProcessed: result.pagesProcessed, truncated: result.truncated };
      }
    } catch (e) {
      if (!text) return res.status(422).json({ error: `Impossible de lire le PDF : ${e.message}` });
    }
  }

  if (!text) {
    return res.status(422).json({
      error: OCR_ENABLED
        ? 'Impossible de lire le PDF : aucun texte détecté (même après OCR)'
        : "PDF illisible : il s'agit probablement d'un scan. L'OCR n'est pas disponible sur cette version web — importez-le depuis l'application locale, ou saisissez les informations manuellement.",
    });
  }

  res.json({ pdf_text: text, filename: req.file.originalname, ocr, ocrInfo });
});

// Toute adresse /api inconnue répond en JSON (sinon l'écran attendrait).
app.use('/api', apiNotFound);

// En production Electron (jamais sur Vercel, qui sert lui-même le build
// client via outputDirectory), servir les fichiers statiques du client React.
// client/dist/ se trouve deux niveaux au-dessus de server/src/
if (isProd && !isVercel) {
  const clientDist = join(__dirname, '..', '..', 'client', 'dist');
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    // Toute route non-API renvoie index.html (React Router côté client)
    app.get('*', (req, res) => {
      if (!req.path.startsWith('/api')) {
        res.sendFile(join(clientDist, 'index.html'));
      }
    });
  }
}

// Toujours en dernier : rattrape les erreurs de toutes les routes.
app.use(errorHandler);

// Sur Vercel, ce module est importé par api/index.js (fonction serverless) qui gère lui-même l'écoute des requêtes : pas de app.listen().
if (!isVercel) {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => console.log(`API BilanMedical sur http://localhost:${PORT}`));
}

export default app;
