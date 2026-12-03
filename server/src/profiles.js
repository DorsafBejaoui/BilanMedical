import { Router } from 'express';
import db from './db/index.js';

const router = Router();

const FIELDS = [
  'name', 'avatar', 'color', 'sex', 'birth_date', 'height_cm', 'weight_kg', 'smoker',
  'family_history', 'notes', 'last_mammography', 'last_cervical', 'last_colorectal',
];

// Liste des profils (pour l'écran de sélection)
router.get('/', async (req, res) => {
  res.json(await db.all('SELECT * FROM profiles ORDER BY created_at ASC'));
});

router.get('/:id', async (req, res) => {
  const row = await db.get('SELECT * FROM profiles WHERE id = ?', [req.params.id]);
  if (!row) return res.status(404).json({ error: 'Profil introuvable' });
  res.json(row);
});

router.post('/', async (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Le nom est requis' });
  const avatar = req.body.avatar || '👤';
  const info = await db.run(
    'INSERT INTO profiles (name, avatar, color) VALUES (?, ?, ?)',
    [name, avatar, req.body.color || null]
  );
  res.status(201).json(await db.get('SELECT * FROM profiles WHERE id = ?', [info.lastInsertRowid]));
});

router.put('/:id', async (req, res) => {
  const existing = await db.get('SELECT * FROM profiles WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Profil introuvable' });

  const data = {};
  for (const f of FIELDS) {
    if (req.body[f] !== undefined) data[f] = req.body[f] === '' ? null : req.body[f];
  }
  if (data.name !== undefined && !String(data.name).trim()) {
    return res.status(400).json({ error: 'Le nom est requis' });
  }
  if (data.smoker !== undefined) data.smoker = data.smoker ? 1 : 0;

  const cols = Object.keys(data);
  if (cols.length) {
    await db.run(
      `UPDATE profiles SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      [...cols.map((c) => data[c]), req.params.id]
    );
  }
  res.json(await db.get('SELECT * FROM profiles WHERE id = ?', [req.params.id]));
});

// Suppression (impossible de supprimer le dernier profil restant)
router.delete('/:id', async (req, res) => {
  const { n: count } = await db.get('SELECT COUNT(*) AS n FROM profiles');
  if (count <= 1) return res.status(400).json({ error: 'Impossible de supprimer le dernier profil' });
  const info = await db.run('DELETE FROM profiles WHERE id = ?', [req.params.id]);
  if (info.changes === 0) return res.status(404).json({ error: 'Profil introuvable' });
  res.status(204).end();
});

export default router;
