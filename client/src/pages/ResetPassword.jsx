import { useState } from 'react';
import { api } from '../api.js';

export default function ResetPassword() {
  const token = new URLSearchParams(window.location.search).get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) return setError('Les mots de passe ne correspondent pas');
    setBusy(true);
    try {
      await api.auth.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="profile-select">
      <div className="profile-select-box">
        <h1>🩺 Suivi Ma Santé</h1>
        <p className="muted">Nouveau mot de passe</p>

        {error && <p className="error">{error}</p>}

        {done ? (
          <>
            <p>Mot de passe mis à jour. Vous pouvez maintenant vous connecter.</p>
            <div className="form-actions">
              <a className="btn" href="/">Retour à la connexion</a>
            </div>
          </>
        ) : (
          <form className="form" onSubmit={submit}>
            <label>
              Nouveau mot de passe
              <input
                autoFocus
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
            </label>
            <label>
              Confirmer le mot de passe
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                minLength={8}
                required
              />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn" disabled={busy}>Valider</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
