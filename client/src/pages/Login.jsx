import { useState } from 'react';
import { api } from '../api.js';

export default function Login({ onSuccess }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [forgotMessage, setForgotMessage] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.auth.login(password);
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitForgot = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api.auth.forgotPassword();
      setForgotMessage(res.message);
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
        <p className="muted">Connexion</p>

        {error && <p className="error">{error}</p>}

        {!forgot ? (
          <form className="form" onSubmit={submit}>
            <label>
              Mot de passe
              <input
                autoFocus
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn" disabled={busy}>Se connecter</button>
            </div>
            <p className="muted">
              <button type="button" className="link-btn" onClick={() => { setForgot(true); setError(null); }}>
                Mot de passe oublié ?
              </button>
            </p>
          </form>
        ) : (
          <form className="form" onSubmit={submitForgot}>
            {forgotMessage ? (
              <p>{forgotMessage}</p>
            ) : (
              <p className="muted">Un lien de réinitialisation sera envoyé à l'adresse email configurée, si elle existe.</p>
            )}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => { setForgot(false); setForgotMessage(null); setError(null); }}>
                Retour
              </button>
              {!forgotMessage && (
                <button type="submit" className="btn" disabled={busy}>Envoyer le lien</button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
