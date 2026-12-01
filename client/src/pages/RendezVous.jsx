import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatDateTime, nowLocal } from '../helpers.js';

const STATUS = { a_venir: 'À venir', termine: 'Terminé', annule: 'Annulé' };
const emptyForm = () => ({
  title: '', doctor: '', specialty: '', location: '',
  starts_at: nowLocal(true), status: 'a_venir', notes: '',
});

export default function RendezVous() {
  const [items, setItems] = useState([]);
  const [editId, setEditId] = useState(null); // null | 'new' | id
  const [row, setRow] = useState(emptyForm());
  const [filter, setFilter] = useState('tous');
  const [sortDir, setSortDir] = useState('desc'); // desc = plus récent d'abord
  const [error, setError] = useState(null);

  const load = () => api.list('appointments').then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const startNew = () => { setRow(emptyForm()); setEditId('new'); };
  const startEdit = (a) => { setRow({ ...emptyForm(), ...a }); setEditId(a.id); };
  const cancel = () => { setEditId(null); setRow(emptyForm()); };
  const set = (k, v) => setRow((r) => ({ ...r, [k]: v }));

  const save = async () => {
    if (!row.title.trim() || !row.starts_at) return;
    try {
      if (editId === 'new') await api.create('appointments', row);
      else await api.update('appointments', editId, row);
      cancel();
      load();
    } catch (err) { setError(err.message); }
  };

  const remove = async (id) => {
    if (!confirm('Supprimer ce rendez-vous ?')) return;
    await api.remove('appointments', id);
    load();
  };

  const filtered = (filter === 'tous' ? items : items.filter((a) => a.status === filter))
    .slice()
    .sort((a, b) => {
      const diff = new Date(b.starts_at) - new Date(a.starts_at);
      return sortDir === 'desc' ? diff : -diff;
    });

  const editableRow = (
    <>
      <td><input style={{ width: 150 }} placeholder="Motif / Titre" autoFocus value={row.title} onChange={(e) => set('title', e.target.value)} /></td>
      <td><input style={{ width: 110 }} placeholder="Médecin" value={row.doctor || ''} onChange={(e) => set('doctor', e.target.value)} /></td>
      <td><input style={{ width: 110 }} placeholder="Spécialité" value={row.specialty || ''} onChange={(e) => set('specialty', e.target.value)} /></td>
      <td><input style={{ width: 110 }} placeholder="Lieu" value={row.location || ''} onChange={(e) => set('location', e.target.value)} /></td>
      <td><input type="datetime-local" style={{ width: 170 }} value={row.starts_at} onChange={(e) => set('starts_at', e.target.value)} /></td>
      <td>
        <select style={{ width: 100 }} value={row.status} onChange={(e) => set('status', e.target.value)}>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </td>
      <td><input style={{ width: 140 }} value={row.notes || ''} onChange={(e) => set('notes', e.target.value)} /></td>
      <td className="no-print" style={{ display: 'flex', gap: 6 }}>
        <button className="btn small" onClick={save} disabled={!row.title.trim()}>✓</button>
        <button className="btn small ghost" onClick={cancel}>✕</button>
      </td>
    </>
  );

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h2>📅 Rendez-vous</h2>
          <p className="muted">Vos consultations passées et à venir</p>
        </div>
        <button className="btn" onClick={startNew} disabled={editId !== null}>+ Nouveau rendez-vous</button>
      </header>

      {error && <p className="error">{error}</p>}

      <div className="filters">
        {['tous', 'a_venir', 'termine', 'annule'].map((f) => (
          <button key={f} className={`chip ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
            {f === 'tous' ? 'Tous' : STATUS[f]}
          </button>
        ))}
        <button
          className="chip"
          style={{ marginLeft: 'auto' }}
          onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
          title="Changer l'ordre de tri"
        >
          {sortDir === 'desc' ? '↓ Plus récent d’abord' : '↑ Plus ancien d’abord'}
        </button>
      </div>

      <div className="panel" style={{ padding: 0, overflowX: 'auto' }}>
        <table className="table">
          <thead>
            <tr>
              <th>Motif / Titre</th>
              <th>Médecin</th>
              <th>Spécialité</th>
              <th>Lieu</th>
              <th>Date et heure</th>
              <th>Statut</th>
              <th>Notes</th>
              <th className="no-print">Actions</th>
            </tr>
          </thead>
          <tbody>
            {editId === 'new' && <tr>{editableRow}</tr>}

            {filtered.length === 0 && editId !== 'new' && (
              <tr><td colSpan={8} className="muted">Aucun rendez-vous.</td></tr>
            )}

            {filtered.map((a) => (
              <tr key={a.id} className={a.status === 'annule' ? 'status-annule' : ''}>
                {editId === a.id ? editableRow : (
                  <>
                    <td><strong>{a.title}</strong></td>
                    <td className="muted">{a.doctor || '—'}</td>
                    <td className="muted">{a.specialty || '—'}</td>
                    <td className="muted">{a.location || '—'}</td>
                    <td>{formatDateTime(a.starts_at)}</td>
                    <td><span className={`tag tag-${a.status}`}>{STATUS[a.status]}</span></td>
                    <td className="muted">{a.notes || '—'}</td>
                    <td className="no-print" style={{ display: 'flex', gap: 6 }}>
                      <button className="icon-btn" title="Modifier" onClick={() => startEdit(a)} disabled={editId !== null}>✏️</button>
                      <button className="icon-btn danger" title="Supprimer" onClick={() => remove(a.id)} disabled={editId !== null}>🗑</button>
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
