import { Router } from 'express';
import db from './db.js';

/**
 * Fabrique de routeur CRUD générique pour une table rattachée à un profil
 * (nécessite req.profileId, injecté par le middleware requireProfile).
 * @param {string} table  - nom de la table
 * @param {string[]} fields - colonnes modifiables par l'utilisateur
 * @param {string} orderBy - clause ORDER BY (sans le mot-clé)
 */
export function crudRouter(table, fields, orderBy = 'id DESC') {
  const router = Router();

  const pick = (body) => {
    const data = {};
    for (const f of fields) {
      if (body[f] !== undefined) data[f] = body[f] === '' ? null : body[f];
    }
    return data;
  };

  // Liste (du profil courant uniquement)
  router.get('/', (req, res) => {
    const rows = db.prepare(`SELECT * FROM ${table} WHERE profile_id = ? ORDER BY ${orderBy}`).all(req.profileId);
    res.json(rows);
  });

  // Détail
  router.get('/:id', (req, res) => {
    const row = db.prepare(`SELECT * FROM ${table} WHERE id = ? AND profile_id = ?`).get(req.params.id, req.profileId);
    if (!row) return res.status(404).json({ error: 'Introuvable' });
    res.json(row);
  });

  // Création (rattachée automatiquement au profil courant)
  router.post('/', (req, res) => {
    const data = pick(req.body);
    data.profile_id = req.profileId;
    const cols = Object.keys(data);
    const placeholders = cols.map(() => '?').join(', ');
    const info = db
      .prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`)
      .run(...cols.map((c) => data[c]));
    const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(info.lastInsertRowid);
    res.status(201).json(row);
  });

  // Mise à jour
  router.put('/:id', (req, res) => {
    const existing = db.prepare(`SELECT * FROM ${table} WHERE id = ? AND profile_id = ?`).get(req.params.id, req.profileId);
    if (!existing) return res.status(404).json({ error: 'Introuvable' });
    const data = pick(req.body);
    const cols = Object.keys(data);
    if (cols.length === 0) return res.json(existing);
    const assignments = cols.map((c) => `${c} = ?`).join(', ');
    db.prepare(`UPDATE ${table} SET ${assignments} WHERE id = ? AND profile_id = ?`).run(
      ...cols.map((c) => data[c]),
      req.params.id,
      req.profileId
    );
    const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
    res.json(row);
  });

  // Suppression
  router.delete('/:id', (req, res) => {
    const info = db.prepare(`DELETE FROM ${table} WHERE id = ? AND profile_id = ?`).run(req.params.id, req.profileId);
    if (info.changes === 0) return res.status(404).json({ error: 'Introuvable' });
    res.status(204).end();
  });

  return router;
}
