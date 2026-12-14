-- Schéma BilanMedical — Postgres (Supabase), équivalent du schéma SQLite local.
-- created_at/updated_at restent du TEXT au format ISO (comme en SQLite) pour
-- que le code applicatif (routes, synthèse, affichage client) soit strictement
-- identique entre les deux pilotes.

CREATE TABLE profiles (
  id                  SERIAL PRIMARY KEY,
  name                TEXT NOT NULL,
  avatar              TEXT,
  color               TEXT,
  sex                 TEXT,
  birth_date          TEXT,
  height_cm           DOUBLE PRECISION,
  weight_kg           DOUBLE PRECISION,
  smoker              INTEGER DEFAULT 0,
  family_history      TEXT,
  notes               TEXT,
  last_mammography    TEXT,
  last_cervical       TEXT,
  last_colorectal     TEXT,
  created_at          TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
);

CREATE TABLE measurements (
  id          SERIAL PRIMARY KEY,
  type        TEXT NOT NULL,
  value       DOUBLE PRECISION NOT NULL,
  value2      DOUBLE PRECISION,
  unit        TEXT,
  measured_at TEXT NOT NULL,
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  profile_id  INTEGER REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE bilans (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  category    TEXT,
  date        TEXT NOT NULL,
  doctor      TEXT,
  results     TEXT,
  conclusion  TEXT,
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  profile_id  INTEGER REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE appointments (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  doctor      TEXT,
  specialty   TEXT,
  location    TEXT,
  starts_at   TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'a_venir',
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  profile_id  INTEGER REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE summaries (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  date        TEXT NOT NULL,
  content     TEXT,
  tags        TEXT,
  created_at  TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  profile_id  INTEGER REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE blood_tests (
  id          SERIAL PRIMARY KEY,
  date        TEXT NOT NULL,
  lab         TEXT,
  doctor      TEXT,
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  profile_id  INTEGER REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE blood_results (
  id            SERIAL PRIMARY KEY,
  blood_test_id INTEGER NOT NULL REFERENCES blood_tests(id) ON DELETE CASCADE,
  theme         TEXT NOT NULL,
  marker        TEXT NOT NULL,
  value         DOUBLE PRECISION NOT NULL,
  unit          TEXT,
  ref_min       DOUBLE PRECISION,
  ref_max       DOUBLE PRECISION
);

CREATE INDEX idx_blood_results_test ON blood_results(blood_test_id);

CREATE TABLE radiology_reports (
  id          SERIAL PRIMARY KEY,
  date        TEXT NOT NULL,
  exam_type   TEXT,
  body_part   TEXT,
  doctor      TEXT,
  facility    TEXT,
  conclusion  TEXT,
  notes       TEXT,
  pdf_text    TEXT,
  filename    TEXT,
  created_at  TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  profile_id  INTEGER REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE profile_activities (
  id            SERIAL PRIMARY KEY,
  activity_type TEXT NOT NULL,
  frequency     TEXT,
  duration      TEXT,
  created_at    TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  profile_id    INTEGER REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE medications (
  id             SERIAL PRIMARY KEY,
  profile_id     INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  theme          TEXT,
  name           TEXT NOT NULL,
  start_date     TEXT NOT NULL,
  end_date       TEXT,
  duration       TEXT,
  duration_value DOUBLE PRECISION,
  duration_unit  TEXT,
  periodicity    TEXT,
  dosage         TEXT,
  notes          TEXT,
  created_at     TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
);

CREATE INDEX idx_medications_profile ON medications(profile_id);

CREATE TABLE marker_references (
  profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  marker     TEXT NOT NULL,
  theme      TEXT,
  unit       TEXT,
  ref_min    DOUBLE PRECISION,
  ref_max    DOUBLE PRECISION,
  updated_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  PRIMARY KEY (profile_id, marker)
);
