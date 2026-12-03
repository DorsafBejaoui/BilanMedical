import { Router } from 'express';
import db from './db/index.js';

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
  router.get('/', async (req, res) => {
    const rows = await db.all(`SELECT * FROM ${table} WHERE profile_id = ? ORDER BY ${orderBy}`, [req.profileId]);
    res.json(rows);
  });

  // Détail
  router.get('/:id', async (req, res) => {
    const row = await db.get(`SELECT * FROM ${table} WHERE id = ? AND profile_id = ?`, [req.params.id, req.profileId]);
    if (!row) return res.status(404).json({ error: 'Introuvable' });
    res.json(row);
  });

  // Création (rattachée automatiquement au profil courant)
  router.post('/', async (req, res) => {
    const data = pick(req.body);
    data.profile_id = req.profileId;
    const cols = Object.keys(data);
    const placeholders = cols.map(() => '?').join(', ');
    const info = await db.run(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
      cols.map((c) => data[c])
    );
    const row = await db.get(`SELECT * FROM ${table} WHERE id = ?`, [info.lastInsertRowid]);
    res.status(201).json(row);
  });

  // Mise à jour
  router.put('/:id', async (req, res) => {
    const existing = await db.get(`SELECT * FROM ${table} WHERE id = ? AND profile_id = ?`, [req.params.id, req.profileId]);
    if (!existing) return res.status(404).json({ error: 'Introuvable' });
    const data = pick(req.body);
    const cols = Object.keys(data);
    if (cols.length === 0) return res.json(existing);
    const assignments = cols.map((c) => `${c} = ?`).join(', ');
    await db.run(
      `UPDATE ${table} SET ${assignments} WHERE id = ? AND profile_id = ?`,
      [...cols.map((c) => data[c]), req.params.id, req.profileId]
    );
    const row = await db.get(`SELECT * FROM ${table} WHERE id = ?`, [req.params.id]);
    res.json(row);
  });

  // Suppression
  router.delete('/:id', async (req, res) => {
    const info = await db.run(`DELETE FROM ${table} WHERE id = ? AND profile_id = ?`, [req.params.id, req.profileId]);
    if (info.changes === 0) return res.status(404).json({ error: 'Introuvable' });
    res.status(204).end();
  });

  return router;
}
