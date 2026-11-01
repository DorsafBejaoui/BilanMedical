import { Router } from 'express';
import db from './db.js';

const router = Router();

const FIELDS = [
  'name', 'avatar', 'color', 'sex', 'birth_date', 'height_cm', 'weight_kg', 'smoker',
  'family_history', 'notes', 'last_mammography', 'last_cervical', 'last_colorectal',
];

// Liste des profils (pour l'écran de sélection)
router.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM profiles ORDER BY created_at ASC').all());
});

router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM profiles WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Profil introuvable' });
  res.json(row);
});

router.post('/', (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Le nom est requis' });
  const avatar = req.body.avatar || '👤';
  const info = db
    .prepare('INSERT INTO profiles (name, avatar, color) VALUES (?, ?, ?)')
    .run(name, avatar, req.body.color || null);
  res.status(201).json(db.prepare('SELECT * FROM profiles WHERE id = ?').get(info.lastInsertRowid));
});

router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM profiles WHERE id = ?').get(req.params.id);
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
    db.prepare(`UPDATE profiles SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
      .run(...cols.map((c) => data[c]), req.params.id);
  }
  res.json(db.prepare('SELECT * FROM profiles WHERE id = ?').get(req.params.id));
});

// Suppression (impossible de supprimer le dernier profil restant)
router.delete('/:id', (req, res) => {
  const count = db.prepare('SELECT COUNT(*) AS n FROM profiles').get().n;
  if (count <= 1) return res.status(400).json({ error: 'Impossible de supprimer le dernier profil' });
  const info = db.prepare('DELETE FROM profiles WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Profil introuvable' });
  res.status(204).end();
});

export default router;
