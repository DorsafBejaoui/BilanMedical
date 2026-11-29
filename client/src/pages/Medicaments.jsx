import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatDate, nowLocal } from '../helpers.js';
import Modal from '../components/Modal.jsx';

const THEME_SUGGESTIONS = [
  'Cardiovasculaire', 'Cholestérol / Lipides', 'Diabète', 'Thyroïde',
  'Douleur / Anti-inflammatoire', 'Infection / Antibiotique', 'Anxiété / Sommeil',
  'Allergie', 'Digestif', 'Dermatologie', 'Rhumatologie', 'Nutrition',
  'Vitamines / Compléments', 'Autre',
];

const emptyForm = () => ({
  theme: '', name: '', start_date: nowLocal(), duration: '', dosage: '', notes: '',
});

export default function Medicaments() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [editId, setEditId] = useState(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState(null);

  const load = () => api.list('medications').then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const openNew = () => { setForm(emptyForm()); setEditId(null); setOpen(true); };
  const openEdit = (m) => { setForm({ ...emptyForm(), ...m }); setEditId(m.id); setOpen(true); };

  const submit = async (e) => {
    e.preventDefault();
    try {
      if (editId) await api.update('medications', editId, form);
      else await api.create('medications', form);
      setOpen(false);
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
        <button className="btn" onClick={openNew}>+ Nouveau médicament</button>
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

      {filtered.length === 0 ? (
        <p className="muted">Aucun médicament enregistré.</p>
      ) : (
        <div className="card-list">
          {filtered.map((m) => (
            <article key={m.id} className="record-card">
              <div className="record-head">
                <div>
                  {m.theme && <span className="tag">{m.theme}</span>}
                  <h3>{m.name}</h3>
                  <p className="muted">
                    Depuis le {formatDate(m.start_date)}
                    {m.duration && ` · ${m.duration}`}
                  </p>
                  {m.dosage && <p>💉 {m.dosage}</p>}
                </div>
                <div className="record-actions">
                  <button className="icon-btn" onClick={() => openEdit(m)}>✏️</button>
                  <button className="icon-btn danger" onClick={() => remove(m.id)}>🗑</button>
                </div>
              </div>
              {m.notes && <p className="muted">{m.notes}</p>}
            </article>
          ))}
        </div>
      )}

      {open && (
        <Modal title={editId ? 'Modifier le médicament' : 'Nouveau médicament'} onClose={() => setOpen(false)}>
          <form onSubmit={submit} className="form">
            <label>
              Thème médical
              <input
                list="theme-suggestions"
                placeholder="ex : Cholestérol / Lipides, Diabète…"
                value={form.theme}
                onChange={(e) => setForm({ ...form, theme: e.target.value })}
              />
              <datalist id="theme-suggestions">
                {THEME_SUGGESTIONS.map((t) => <option key={t} value={t} />)}
              </datalist>
            </label>

            <label>
              Nom du médicament
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>

            <div className="form-row">
              <label>
                Date de prise (début)
                <input type="date" required value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
              </label>
              <label>
                Durée
                <input placeholder="ex : 10 jours, Traitement continu…" value={form.duration || ''}
                  onChange={(e) => setForm({ ...form, duration: e.target.value })} />
              </label>
            </div>

            <label>
              Dosage
              <input placeholder="ex : 500 mg, 2x/jour" value={form.dosage || ''}
                onChange={(e) => setForm({ ...form, dosage: e.target.value })} />
            </label>

            <label>
              Notes
              <textarea rows="2" value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </label>

            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setOpen(false)}>Annuler</button>
              <button type="submit" className="btn">Enregistrer</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
