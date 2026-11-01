import { useState } from 'react';
import { api } from '../api.js';

const AVATAR_CHOICES = ['👤', '👩', '👨', '👧', '👦', '👵', '👴', '🧑', '👶', '🐶', '🐱', '⭐'];

const emptyForm = () => ({ name: '', avatar: '👤' });

export default function ProfileSelect({ profiles, onSelect, onProfilesChange }) {
  const [editing, setEditing] = useState(null); // null | 'new' | profile id
  const [form, setForm] = useState(emptyForm());
  const [error, setError] = useState(null);

  const openNew = () => { setForm(emptyForm()); setEditing('new'); setError(null); };
  const openEdit = (p) => { setForm({ name: p.name, avatar: p.avatar || '👤' }); setEditing(p.id); setError(null); };
  const cancel = () => { setEditing(null); setError(null); };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    try {
      if (editing === 'new') {
        const p = await api.profiles.create(form);
        await onProfilesChange();
        onSelect(p.id);
      } else {
        await api.profiles.update(editing, form);
        await onProfilesChange();
      }
      setEditing(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = async (id, e) => {
    e.stopPropagation();
    if (!confirm('Supprimer ce profil et toutes ses données (bilans, rendez-vous, rapports…) ?')) return;
    try {
      await api.profiles.remove(id);
      await onProfilesChange();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="profile-select">
      <div className="profile-select-box">
        <h1>🩺 Suivi Ma Santé</h1>
        <p className="muted">Qui consulte son suivi ?</p>

        {error && <p className="error">{error}</p>}

        <div className="profile-grid">
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              className="profile-card"
              onClick={() => onSelect(p.id)}
            >
              <span className="profile-card-actions">
                <span
                  role="button"
                  tabIndex={0}
                  className="icon-btn"
                  onClick={(e) => { e.stopPropagation(); openEdit(p); }}
                >
                  ✏️
                </span>
                {profiles.length > 1 && (
                  <span
                    role="button"
                    tabIndex={0}
                    className="icon-btn danger"
                    onClick={(e) => remove(p.id, e)}
                  >
                    🗑
                  </span>
                )}
              </span>
              <span className="profile-card-avatar">{p.avatar || '👤'}</span>
              <span className="profile-card-name">{p.name}</span>
            </button>
          ))}

          <button type="button" className="profile-card profile-card-add" onClick={openNew}>
            <span className="profile-card-avatar">+</span>
            <span className="profile-card-name">Nouveau profil</span>
          </button>
        </div>

        {editing !== null && (
          <form className="form profile-form" onSubmit={submit}>
            <h3>{editing === 'new' ? 'Nouveau profil' : 'Modifier le profil'}</h3>
            <label>
              Nom
              <input
                autoFocus
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="ex : Dorsaf, Papa, Léo…"
                required
              />
            </label>
            <label>Avatar</label>
            <div className="avatar-picker">
              {AVATAR_CHOICES.map((a) => (
                <button
                  type="button"
                  key={a}
                  className={`avatar-choice${form.avatar === a ? ' selected' : ''}`}
                  onClick={() => setForm((f) => ({ ...f, avatar: a }))}
                >
                  {a}
                </button>
              ))}
            </div>
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={cancel}>Annuler</button>
              <button type="submit" className="btn">{editing === 'new' ? 'Créer et ouvrir' : 'Enregistrer'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
