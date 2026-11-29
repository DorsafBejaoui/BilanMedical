import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { nowLocal } from '../helpers.js';

const THEME_SUGGESTIONS = [
  'Cardiovasculaire', 'Cholestérol / Lipides', 'Diabète', 'Thyroïde',
  'Douleur / Anti-inflammatoire', 'Infection / Antibiotique', 'Anxiété / Sommeil',
  'Allergie', 'Digestif', 'Dermatologie', 'Rhumatologie', 'Nutrition',
  'Vitamines / Compléments', 'Autre',
];

const emptyForm = () => ({
  theme: '', name: '', start_date: nowLocal(), end_date: '', duration: '', dosage: '', notes: '',
});

export default function Medicaments() {
  const [items, setItems] = useState([]);
  const [editId, setEditId] = useState(null); // null | 'new' | id
  const [row, setRow] = useState(emptyForm());
  const [query, setQuery] = useState('');
  const [error, setError] = useState(null);

  const load = () => api.list('medications').then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const startNew = () => { setRow(emptyForm()); setEditId('new'); };
  const startEdit = (m) => { setRow({ ...emptyForm(), ...m }); setEditId(m.id); };
  const cancel = () => { setEditId(null); setRow(emptyForm()); };
  const set = (k, v) => setRow((r) => ({ ...r, [k]: v }));

  const save = async () => {
    if (!row.name.trim() || !row.start_date) return;
    try {
      if (editId === 'new') await api.create('medications', row);
      else await api.update('medications', editId, row);
      cancel();
      load();
    } catch (err) { setError(err.message); }
  };

  const remove = async (id) => {
    if (!confirm('Supprimer ce médicament ?')) return;
    await api.remove('medications', id);
    load();
  };

  const q = query.trim().toLowerCase();
  const filtered = q
    ? items.filter((m) => `${m.name} ${m.theme || ''}`.toLowerCase().includes(q))
    : items;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h2>💊 Médicaments</h2>
          <p className="muted">Traitements en cours et historique de prise</p>
        </div>
        <button className="btn" onClick={startNew} disabled={editId !== null}>+ Nouveau médicament</button>
      </header>

      {error && <p className="error">{error}</p>}

      <div className="filters">
        <input
          type="search"
          placeholder="🔍 Filtrer par nom ou thème…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 320 }}
        />
      </div>

      <datalist id="theme-suggestions">
        {THEME_SUGGESTIONS.map((t) => <option key={t} value={t} />)}
      </datalist>

      <div className="panel" style={{ padding: 0, overflowX: 'auto' }}>
        <table className="table">
          <thead>
            <tr>
              <th>Thème</th>
              <th>Médicament</th>
              <th>Date de prise</th>
              <th>Date de fin</th>
              <th>Durée</th>
              <th>Dosage</th>
              <th>Notes</th>
              <th className="no-print">Actions</th>
            </tr>
          </thead>
          <tbody>
            {editId === 'new' && (
              <tr>
                <td>
                  <input list="theme-suggestions" style={{ width: 140 }} placeholder="Thème…"
                    value={row.theme} onChange={(e) => set('theme', e.target.value)} />
                </td>
                <td>
                  <input style={{ width: 150 }} placeholder="Nom du médicament" autoFocus
                    value={row.name} onChange={(e) => set('name', e.target.value)} />
                </td>
                <td><input type="date" style={{ width: 140 }} value={row.start_date} onChange={(e) => set('start_date', e.target.value)} /></td>
                <td><input type="date" style={{ width: 140 }} value={row.end_date || ''} onChange={(e) => set('end_date', e.target.value)} /></td>
                <td><input style={{ width: 120 }} placeholder="ex : 10 jours" value={row.duration || ''} onChange={(e) => set('duration', e.target.value)} /></td>
                <td><input style={{ width: 130 }} placeholder="ex : 500 mg, 2x/j" value={row.dosage || ''} onChange={(e) => set('dosage', e.target.value)} /></td>
                <td><input style={{ width: 140 }} value={row.notes || ''} onChange={(e) => set('notes', e.target.value)} /></td>
                <td className="no-print" style={{ display: 'flex', gap: 6 }}>
                  <button className="btn small" onClick={save} disabled={!row.name.trim()}>✓</button>
                  <button className="btn small ghost" onClick={cancel}>✕</button>
                </td>
              </tr>
            )}

            {filtered.length === 0 && editId !== 'new' && (
              <tr><td colSpan={8} className="muted">Aucun médicament enregistré.</td></tr>
            )}

            {filtered.map((m) => (
              <tr key={m.id}>
                {editId === m.id ? (
                  <>
                    <td>
                      <input list="theme-suggestions" style={{ width: 140 }}
                        value={row.theme || ''} onChange={(e) => set('theme', e.target.value)} />
                    </td>
                    <td><input style={{ width: 150 }} value={row.name} onChange={(e) => set('name', e.target.value)} /></td>
                    <td><input type="date" style={{ width: 140 }} value={row.start_date} onChange={(e) => set('start_date', e.target.value)} /></td>
                    <td><input type="date" style={{ width: 140 }} value={row.end_date || ''} onChange={(e) => set('end_date', e.target.value)} /></td>
                    <td><input style={{ width: 120 }} value={row.duration || ''} onChange={(e) => set('duration', e.target.value)} /></td>
                    <td><input style={{ width: 130 }} value={row.dosage || ''} onChange={(e) => set('dosage', e.target.value)} /></td>
                    <td><input style={{ width: 140 }} value={row.notes || ''} onChange={(e) => set('notes', e.target.value)} /></td>
                    <td className="no-print" style={{ display: 'flex', gap: 6 }}>
                      <button className="btn small" onClick={save} disabled={!row.name.trim()}>✓</button>
                      <button className="btn small ghost" onClick={cancel}>✕</button>
                    </td>
                  </>
                ) : (
                  <>
                    <td>{m.theme ? <span className="tag">{m.theme}</span> : <span className="muted">—</span>}</td>
                    <td><strong>{m.name}</strong></td>
                    <td>{formatCell(m.start_date)}</td>
                    <td>{formatCell(m.end_date)}</td>
                    <td className="muted">{m.duration || '—'}</td>
                    <td className="muted">{m.dosage || '—'}</td>
                    <td className="muted">{m.notes || '—'}</td>
                    <td className="no-print" style={{ display: 'flex', gap: 6 }}>
                      <button className="icon-btn" title="Modifier" onClick={() => startEdit(m)} disabled={editId !== null}>✏️</button>
                      <button className="icon-btn danger" title="Supprimer" onClick={() => remove(m.id)} disabled={editId !== null}>🗑</button>
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function formatCell(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}
