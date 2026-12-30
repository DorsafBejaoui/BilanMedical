// Pilote SQLite (local / Electron). Même schéma et mêmes migrations qu'avant
// l'introduction de la couche d'adaptateur — seul le point d'accès change :
// les méthodes sont désormais async pour exposer la même interface que le
// futur pilote Postgres (web/Vercel), sans changer le comportement local.
import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { mkdirSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

// En mode Electron, DB_PATH pointe vers un dossier userData persistant.
// En mode développement, on utilise le dossier data/ local au projet.
const dbPath = process.env.DB_PATH
  ? process.env.DB_PATH
  : join(__dirname, '..', '..', '..', 'data', 'bilanmedical.db');

mkdirSync(dirname(dbPath), { recursive: true });

const raw = new Database(dbPath);
raw.pragma('journal_mode = WAL');
raw.pragma('foreign_keys = ON');

// Schéma de la base de données
raw.exec(`
  -- Profils (un par membre du foyer — chacun a son propre suivi)
  CREATE TABLE IF NOT EXISTS profiles (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    name                TEXT NOT NULL,
    avatar              TEXT,                 -- emoji
    color               TEXT,                 -- couleur d'accent (hex)
    sex                 TEXT,                 -- F | M
    birth_date          TEXT,                 -- AAAA-MM-JJ
    height_cm           REAL,
    weight_kg           REAL,
    smoker              INTEGER DEFAULT 0,    -- 0 | 1
    family_history      TEXT,                 -- antécédents familiaux (texte libre)
    notes               TEXT,
    last_mammography    TEXT,                 -- date du dernier dépistage du sein
    last_cervical       TEXT,                 -- date du dernier frottis / test HPV
    last_colorectal     TEXT,                 -- date du dernier dépistage colorectal
    created_at          TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Suivi de santé : mesures (poids, tension, glycémie, etc.)
  CREATE TABLE IF NOT EXISTS measurements (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    type        TEXT NOT NULL,          -- poids, tension, frequence_cardiaque, glycemie, temperature, saturation, ...
    value       REAL NOT NULL,          -- valeur principale
    value2      REAL,                   -- valeur secondaire (ex : tension diastolique)
    unit        TEXT,                   -- kg, mmHg, bpm, mg/dL, °C, %
    measured_at TEXT NOT NULL,          -- ISO date/heure de la mesure
    notes       TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Bilans médicaux (analyses, imagerie, examens)
  CREATE TABLE IF NOT EXISTS bilans (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT NOT NULL,
    category    TEXT,                   -- analyse_sang, imagerie, cardiologie, ...
    date        TEXT NOT NULL,
    doctor      TEXT,
    results     TEXT,                   -- résultats / valeurs
    conclusion  TEXT,
    notes       TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Rendez-vous médicaux
  CREATE TABLE IF NOT EXISTS appointments (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT NOT NULL,
    doctor      TEXT,
    specialty   TEXT,
    location    TEXT,
    starts_at   TEXT NOT NULL,          -- ISO date/heure
    status      TEXT NOT NULL DEFAULT 'a_venir',  -- a_venir, termine, annule
    notes       TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Résumés médicaux (synthèses, antécédents, traitements)
  CREATE TABLE IF NOT EXISTS summaries (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT NOT NULL,
    date        TEXT NOT NULL,
    content     TEXT,
    tags        TEXT,                   -- mots-clés séparés par des virgules
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Rapports de bilans sanguins (un rapport = une prise de sang à une date)
  CREATE TABLE IF NOT EXISTS blood_tests (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    date        TEXT NOT NULL,
    lab         TEXT,                   -- laboratoire
    doctor      TEXT,                   -- médecin prescripteur
    notes       TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Résultats individuels d'un bilan sanguin (un marqueur = une ligne)
  CREATE TABLE IF NOT EXISTS blood_results (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    blood_test_id INTEGER NOT NULL REFERENCES blood_tests(id) ON DELETE CASCADE,
    theme         TEXT NOT NULL,        -- foie, cholesterol, thyroide, ...
    marker        TEXT NOT NULL,        -- ASAT, LDL, TSH, ...
    value         REAL NOT NULL,
    unit          TEXT,
    ref_min       REAL,                 -- borne basse de référence (optionnelle)
    ref_max       REAL                  -- borne haute de référence (optionnelle)
  );

  CREATE INDEX IF NOT EXISTS idx_blood_results_test ON blood_results(blood_test_id);

  -- Rapports de radiologie (radio, écho, IRM, scanner, etc.)
  CREATE TABLE IF NOT EXISTS radiology_reports (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    date        TEXT NOT NULL,
    exam_type   TEXT,                   -- Radio, Échographie, IRM, Scanner, Mammographie…
    body_part   TEXT,                   -- partie du corps concernée
    doctor      TEXT,                   -- médecin prescripteur / radiologue
    facility    TEXT,                   -- établissement / cabinet
    conclusion  TEXT,                   -- conclusion / résultat en texte libre
    notes       TEXT,
    pdf_text    TEXT,                   -- texte extrait du PDF (brut)
    filename    TEXT,                   -- nom du fichier d'origine
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Activités physiques (plusieurs par profil)
  CREATE TABLE IF NOT EXISTS profile_activities (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    activity_type TEXT NOT NULL,
    frequency  TEXT,
    duration   TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Médicaments / traitements
  CREATE TABLE IF NOT EXISTS medications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    theme      TEXT,                   -- thème médical (ex : Cardiovasculaire, Diabète…)
    name       TEXT NOT NULL,          -- nom du médicament
    start_date     TEXT NOT NULL,      -- date de prise (début du traitement)
    end_date       TEXT,               -- date de fin (calculée ou saisie manuellement)
    duration       TEXT,               -- durée affichée (ex : « 10 jours », « Traitement continu »)
    duration_value REAL,               -- quantité de la durée (ex : 10)
    duration_unit  TEXT,               -- unité : jours | semaines | mois | continu
    periodicity    TEXT,               -- périodicité de prise (ex : « 2 fois/jour »)
    dosage         TEXT,               -- dosage (ex : « 500 mg »)
    notes      TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_medications_profile ON medications(profile_id);
`);

// Migration : ajoute les colonnes manquantes aux installations existantes de medications
for (const col of ['end_date TEXT', 'duration_value REAL', 'duration_unit TEXT', 'periodicity TEXT']) {
  try { raw.exec(`ALTER TABLE medications ADD COLUMN ${col}`); } catch { /* déjà existante */ }
}

// --- Migration multi-profils -----------------------------------------------
// Ajoute profile_id à toutes les tables de données personnelles, migre
// l'ancien profil unique (table `profile`, id = 1) vers un premier profil,
// et rattache toutes les données existantes à ce profil.
const PROFILE_SCOPED_TABLES = [
  'measurements', 'bilans', 'appointments', 'summaries',
  'blood_tests', 'radiology_reports', 'profile_activities',
];
for (const table of PROFILE_SCOPED_TABLES) {
  try { raw.exec(`ALTER TABLE ${table} ADD COLUMN profile_id INTEGER REFERENCES profiles(id) ON DELETE CASCADE`); } catch { /* déjà existante */ }
}

const profilesCount = raw.prepare('SELECT COUNT(*) AS n FROM profiles').get().n;
if (profilesCount === 0) {
  const hasOldProfileTable = raw
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'profile'`)
    .get();
  let defaultProfileId = null;

  if (hasOldProfileTable) {
    const old = raw.prepare('SELECT * FROM profile WHERE id = 1').get();
    if (old) {
      const r = raw
        .prepare(
          `INSERT INTO profiles
             (name, avatar, sex, birth_date, height_cm, weight_kg, smoker, family_history, notes,
              last_mammography, last_cervical, last_colorectal)
           VALUES ('Profil principal', '👤', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          old.sex, old.birth_date, old.height_cm, old.weight_kg, old.smoker,
          old.family_history, old.notes, old.last_mammography, old.last_cervical, old.last_colorectal
        );
      defaultProfileId = r.lastInsertRowid;

      // Les anciennes activités physiques (colonnes sur `profile`) n'ont pas
      // d'équivalent direct dans profile_activities : si la table est vide,
      // on les reporte sous forme d'une entrée.
      if (old.activity_type) {
        const hasActivities = raw.prepare('SELECT COUNT(*) AS n FROM profile_activities').get().n;
        if (hasActivities === 0) {
          raw.prepare(
            'INSERT INTO profile_activities (activity_type, frequency, duration, profile_id) VALUES (?, ?, ?, ?)'
          ).run(old.activity_type, old.activity_frequency, old.activity_duration, defaultProfileId);
        }
      }
    }
    raw.exec('DROP TABLE profile');
  }

  if (!defaultProfileId) {
    defaultProfileId = raw
      .prepare(`INSERT INTO profiles (name, avatar) VALUES ('Profil principal', '👤')`)
      .run().lastInsertRowid;
  }

  for (const table of PROFILE_SCOPED_TABLES) {
    raw.prepare(`UPDATE ${table} SET profile_id = ? WHERE profile_id IS NULL`).run(defaultProfileId);
  }
}

// --- Valeurs usuelles personnalisées (priorité maximale sur catalogue et PDF) ---
// Clé composée (profile_id, marker) : chaque profil a ses propres valeurs usuelles.
const mrInfo = raw.prepare(`PRAGMA table_info(marker_references)`).all();
const mrExists = mrInfo.length > 0;
const mrHasProfileId = mrInfo.some((c) => c.name === 'profile_id');

if (mrExists && !mrHasProfileId) {
  raw.exec('ALTER TABLE marker_references RENAME TO marker_references_old');
}
raw.exec(`
  CREATE TABLE IF NOT EXISTS marker_references (
    profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    marker     TEXT NOT NULL,
    theme      TEXT,
    unit       TEXT,
    ref_min    REAL,
    ref_max    REAL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (profile_id, marker)
  );

  -- Authentification du déploiement web (voir server/src/auth.js). Jamais
  -- utilisée en local/Electron (aucune connexion requise), mais la table
  -- existe pour que le code partagé n'échoue pas s'il est appelé par erreur.
  CREATE TABLE IF NOT EXISTS site_auth (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    password_hash       TEXT NOT NULL,
    reset_email         TEXT,
    reset_token         TEXT,
    reset_token_expires TEXT,
    updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
    session_version     INTEGER NOT NULL DEFAULT 1  -- augmente à chaque changement de mot de passe
  );

  -- Compteurs de tentatives du site (voir server/src/limits.js), eux aussi
  -- inutilisés en local.
  CREATE TABLE IF NOT EXISTS auth_limits (
    key      TEXT PRIMARY KEY,
    hits     INTEGER NOT NULL,
    reset_at INTEGER NOT NULL               -- fin de la période (millisecondes)
  );
`);
try { raw.exec('ALTER TABLE site_auth ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1'); } catch { /* déjà existante */ }
if (mrExists && !mrHasProfileId) {
  const firstProfileId = raw.prepare('SELECT id FROM profiles ORDER BY id ASC LIMIT 1').get()?.id;
  if (firstProfileId) {
    const oldRows = raw.prepare('SELECT * FROM marker_references_old').all();
    const ins = raw.prepare(
      `INSERT OR IGNORE INTO marker_references (profile_id, marker, theme, unit, ref_min, ref_max, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const r of oldRows) ins.run(firstProfileId, r.marker, r.theme, r.unit, r.ref_min, r.ref_max, r.updated_at);
  }
  raw.exec('DROP TABLE marker_references_old');
}

// --- Interface async commune (identique au pilote Postgres) ----------------
// better-sqlite3 est synchrone ; on enveloppe simplement dans des Promises
// pour exposer la même API que le pilote web, sans changer le comportement.
function get(sql, params = []) {
  return Promise.resolve(raw.prepare(sql).get(...params));
}

function all(sql, params = []) {
  return Promise.resolve(raw.prepare(sql).all(...params));
}

function run(sql, params = []) {
  const info = raw.prepare(sql).run(...params);
  return Promise.resolve({ lastInsertRowid: info.lastInsertRowid, changes: info.changes });
}

// Transaction simple via BEGIN/COMMIT/ROLLBACK (connexion unique, pas de pool).
// Note : en local, usage mono-utilisateur donc sans risque pratique ; deux
// transactions strictement concurrentes échoueraient proprement (SQLite
// refuse un BEGIN imbriqué) plutôt que de corrompre les données.
async function transaction(fn) {
  raw.exec('BEGIN');
  try {
    const result = await fn({ get, all, run });
    raw.exec('COMMIT');
    return result;
  } catch (err) {
    raw.exec('ROLLBACK');
    throw err;
  }
}

export default { get, all, run, transaction };
