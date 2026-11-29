import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { nowLocal } from '../helpers.js';

const THEME_SUGGESTIONS = [
  'Cardiovasculaire', 'Cholestérol / Lipides', 'Diabète', 'Thyroïde',
  'Douleur / Anti-inflammatoire', 'Infection / Antibiotique', 'Anxiété / Sommeil',
  'Allergie', 'Digestif', 'Dermatologie', 'Rhumatologie', 'Nutrition',
  'Vitamines / Compléments', 'Autre',
];

const PERIODICITY_SUGGESTIONS = [
  '1 fois/jour', '2 fois/jour', '3 fois/jour', '4 fois/jour',
  'Toutes les 8h', 'Toutes les 12h', '1 fois/semaine', 'Au besoin',
];

const DURATION_UNITS = [
  { value: 'jours', label: 'jour(s)' },
  { value: 'semaines', label: 'semaine(s)' },
  { value: 'mois', label: 'mois' },
  { value: 'continu', label: 'Traitement continu' },
];

const emptyForm = () => ({
  theme: '', name: '', start_date: nowLocal(), end_date: '',
  duration: '', duration_value: '', duration_unit: '',
  periodicity: '', dosage: '', notes: '',
});

// Date de fin = date de début + durée (nombre + unité). Pas de date de fin
// pour un traitement continu, ou tant que la durée n'est pas renseignée.
function computeEndDate(startDate, value, unit) {
  if (!startDate || !value || !unit || unit === 'continu') return '';
  const n = Number(value);
  if (!n || n <= 0) return '';
  const d = new Date(startDate);
  if (isNaN(d)) return '';
  if (unit === 'jours') d.setDate(d.getDate() + n);
  else if (unit === 'semaines') d.setDate(d.getDate() + n * 7);
  else if (unit === 'mois') d.setMonth(d.getMonth() + n);
  else return '';
  return d.toISOString().slice(0, 10);
}

function formatDuration(value, unit) {
  if (unit === 'continu') return 'Traitement continu';
  if (!value || !unit) return '';
  const unitLabel = DURATION_UNITS.find((u) => u.value === unit)?.label || unit;
  return `${value} ${unitLabel}`;
}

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

  // Modifie un champ ; recalcule automatiquement la date de fin quand la
  // date de début, la quantité ou l'unité de durée changent.
  const set = (k, v) => {
    setRow((r) => {
      const next = { ...r, [k]: v };
      if (k === 'start_date' || k === 'duration_value' || k === 'duration_unit') {
        next.end_date = computeEndDate(next.start_date, next.duration_value, next.duration_unit);
      }
      return next;
    });
  };

  const save = async () => {
    if (!row.name.trim() || !row.start_date) return;
    const payload = { ...row, duration: formatDuration(row.duration_value, row.duration_unit) };
    try {
      if (editId === 'new') await api.create('medications', payload);
      else await api.update('medications', editId, payload);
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

  const editableRow = (
    <>
      <td>
        <input list="theme-suggestions" style={{ width: 140 }} placeholder="Thème…"
          value={row.theme || ''} onChange={(e) => set('theme', e.target.value)} />
      </td>
      <td>
        <input style={{ width: 150 }} placeholder="Nom du médicament" autoFocus
          value={row.name} onChange={(e) => set('name', e.target.value)} />
      </td>
      <td><input type="date" style={{ width: 140 }} value={row.start_date} onChange={(e) => set('start_date', e.target.value)} /></td>
      <td>
        <input type="date" style={{ width: 140 }} value={row.end_date || ''} onChange={(e) => set('end_date', e.target.value)}
          disabled={row.duration_unit === 'continu'} title="Calculée automatiquement, modifiable" />
      </td>
      <td style={{ display: 'flex', gap: 4 }}>
        <input type="number" min="1" step="1" style={{ width: 55 }} placeholder="N°"
          value={row.duration_value || ''} onChange={(e) => set('duration_value', e.target.value)}
          disabled={row.duration_unit === 'continu'} />
        <select style={{ width: 100 }} value={row.duration_unit || ''} onChange={(e) => set('duration_unit', e.target.value)}>
          <option value="">—</option>
          {DURATION_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
        </select>
      </td>
      <td>
        <input list="periodicity-suggestions" style={{ width: 120 }} placeholder="ex : 2 fois/jour"
          value={row.periodicity || ''} onChange={(e) => set('periodicity', e.target.value)} />
      </td>
      <td><input style={{ width: 110 }} placeholder="ex : 500 mg" value={row.dosage || ''} onChange={(e) => set('dosage', e.target.value)} /></td>
      <td><input style={{ width: 140 }} value={row.notes || ''} onChange={(e) => set('notes', e.target.value)} /></td>
      <td className="no-print" style={{ display: 'flex', gap: 6 }}>
        <button className="btn small" onClick={save} disabled={!row.name.trim()}>✓</button>
        <button className="btn small ghost" onClick={cancel}>✕</button>
      </td>
    </>
  );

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
      <datalist id="periodicity-suggestions">
        {PERIODICITY_SUGGESTIONS.map((p) => <option key={p} value={p} />)}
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
              <th>Périodicité</th>
              <th>Dosage</th>
              <th>Notes</th>
              <th className="no-print">Actions</th>
            </tr>
          </thead>
          <tbody>
            {editId === 'new' && <tr>{editableRow}</tr>}

            {filtered.length === 0 && editId !== 'new' && (
              <tr><td colSpan={9} className="muted">Aucun médicament enregistré.</td></tr>
            )}

            {filtered.map((m) => (
              <tr key={m.id}>
                {editId === m.id ? editableRow : (
                  <>
                    <td>{m.theme ? <span className="tag">{m.theme}</span> : <span className="muted">—</span>}</td>
                    <td><strong>{m.name}</strong></td>
                    <td>{formatCell(m.start_date)}</td>
                    <td>{formatCell(m.end_date)}</td>
                    <td className="muted">{m.duration || '—'}</td>
                    <td className="muted">{m.periodicity || '—'}</td>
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
