// Sauvegarde téléchargeable : toutes les données de tous les profils.
// La table site_auth (mot de passe du site) n'est volontairement PAS exportée.
import db from './db/index.js';

const TABLES = [
  'profiles', 'profile_activities', 'measurements', 'bilans', 'appointments', 'summaries',
  'medications', 'radiology_reports', 'marker_references', 'blood_tests', 'blood_results',
];

export async function exportData(req, res) {
  const data = {};
  for (const table of TABLES) data[table] = await db.all(`SELECT * FROM ${table}`);
  const date = new Date().toISOString().slice(0, 10);
  res.set('Cache-Control', 'no-store');
  res.set('Content-Disposition', `attachment; filename="suivi-ma-sante-${date}.json"`);
  res.json({ format: 1, exported_at: new Date().toISOString(), data });
}
