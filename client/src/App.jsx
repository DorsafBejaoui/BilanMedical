import { useEffect, useState } from 'react';
import { Routes, Route, NavLink } from 'react-router-dom';
import { api, SESSION_EXPIRED, getCurrentProfileId, setCurrentProfileId } from './api.js';
import ProfileSelect from './pages/ProfileSelect.jsx';
import Dashboard from './pages/Dashboard.jsx';
import BilansSanguins from './pages/BilansSanguins.jsx';
import Radiologie from './pages/Radiologie.jsx';
import RendezVous from './pages/RendezVous.jsx';
import Resumes from './pages/Resumes.jsx';
import Medicaments from './pages/Medicaments.jsx';
import Synthese from './pages/Synthese.jsx';
import Profil from './pages/Profil.jsx';
import Login from './pages/Login.jsx';
import ResetPassword from './pages/ResetPassword.jsx';

const nav = [
  { to: '/', label: 'Tableau de bord', icon: '🏠', end: true },
  { to: '/synthese', label: 'Synthèse santé', icon: '🧠' },
  { to: '/bilans-sanguins', label: 'Bilans sanguins', icon: '📊' },
  { to: '/radiologie', label: 'Rapports Médicaux', icon: '🩻' },
  { to: '/medicaments', label: 'Médicaments', icon: '💊' },
  { to: '/rendez-vous', label: 'Rendez-vous', icon: '📅' },
  { to: '/resumes', label: 'Résumés médicaux', icon: '📋' },
  { to: '/profil', label: 'Mon profil', icon: '👤' },
];

export default function App() {
  // La réinitialisation de mot de passe doit rester accessible même sans
  // être connecté — on la sert avant tout le reste, quel que soit l'état.
  if (window.location.pathname === '/reinitialiser-mot-de-passe') {
    return <ResetPassword />;
  }

  const [profiles, setProfiles] = useState(null); // null = chargement
  const [currentId, setCurrentId] = useState(getCurrentProfileId());
  const [error, setError] = useState(null);
  // Authentification web uniquement (compte familial partagé). authRequired
  // reste `null` tant qu'on ne sait pas (évite un flash de l'écran de
  // connexion sur l'app locale, où il est toujours faux).
  const [authRequired, setAuthRequired] = useState(null);
  // null = pas encore vérifié (évite d'afficher brièvement l'écran de
  // connexion le temps que la session existante soit confirmée).
  const [authenticated, setAuthenticated] = useState(null);

  const loadProfiles = () => api.profiles.list().then(setProfiles).catch((e) => setError(e.message));

  useEffect(() => {
    // Les deux appels partent ensemble : un aller-retour de moins à l'ouverture.
    const status = api.auth.status();
    status.catch(() => {}); // ignorée sur l'app locale, traitée plus bas sur le web
    api.health().then(async (h) => {
      setAuthRequired(h.authRequired);
      if (!h.authRequired) {
        loadProfiles();
        return;
      }
      const { authenticated: ok } = await status;
      setAuthenticated(ok);
      if (ok) loadProfiles();
    }).catch((e) => setError(e.message));
  }, []);

  // Session expirée : retour à l'écran de connexion. Et filet de sécurité :
  // toute erreur non traitée par une page (ex. suppression) est affichée.
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    const onExpired = () => setAuthenticated(false);
    const onUnhandled = (e) => setNotice(e.reason?.message || 'Une erreur est survenue');
    window.addEventListener(SESSION_EXPIRED, onExpired);
    window.addEventListener('unhandledrejection', onUnhandled);
    return () => {
      window.removeEventListener(SESSION_EXPIRED, onExpired);
      window.removeEventListener('unhandledrejection', onUnhandled);
    };
  }, []);

  const selectProfile = (id) => {
    setCurrentProfileId(id);
    setCurrentId(id);
  };

  const switchProfile = () => {
    setCurrentProfileId(null);
    setCurrentId(null);
  };

  const logout = async () => {
    await api.auth.logout().catch(() => {});
    setCurrentProfileId(null);
    setCurrentId(null);
    setAuthenticated(false);
    setProfiles(null);
  };

  if (authRequired && authenticated === false) {
    return <Login onSuccess={() => { setError(null); setNotice(null); setAuthenticated(true); loadProfiles(); }} />;
  }
  if (error) return <div className="page"><p className="error">{error}</p></div>;
  if (authRequired === null) return <div className="page"><p className="muted">Chargement…</p></div>;
  if (authRequired && authenticated === null) return <div className="page"><p className="muted">Chargement…</p></div>;

  if (!profiles) return <div className="page"><p className="muted">Chargement…</p></div>;

  const current = profiles.find((p) => p.id === currentId);

  if (!current) {
    return (
      <ProfileSelect
        profiles={profiles}
        onSelect={selectProfile}
        onProfilesChange={loadProfiles}
      />
    );
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon">🩺</span>
          <div>
            <h1>Suivi Ma Santé</h1>
            <p>Mon carnet de santé</p>
          </div>
        </div>

        <button type="button" className="profile-switcher" onClick={switchProfile}>
          <span className="profile-switcher-avatar">{current.avatar || '👤'}</span>
          <span className="profile-switcher-name">{current.name}</span>
          <span className="profile-switcher-change">Changer</span>
        </button>

        <nav>
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="nav-link">
              <span className="nav-icon">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        {authRequired && (
          <button type="button" className="btn ghost small sidebar-logout" onClick={logout}>
            Se déconnecter
          </button>
        )}
        <footer className="sidebar-footer">
          {authRequired ? 'Données hébergées en ligne (Supabase)' : 'Données stockées localement'}
        </footer>
      </aside>
      <main className="content">
        {notice && (
          <p className="error" role="alert">
            {notice}{' '}
            <button type="button" className="btn ghost small" onClick={() => setNotice(null)}>Fermer</button>
          </p>
        )}
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/synthese" element={<Synthese />} />
          <Route path="/profil" element={<Profil onProfileUpdated={loadProfiles} authRequired={authRequired} />} />
          <Route path="/bilans-sanguins" element={<BilansSanguins />} />
          <Route path="/radiologie" element={<Radiologie />} />
          <Route path="/medicaments" element={<Medicaments />} />
          <Route path="/rendez-vous" element={<RendezVous />} />
          <Route path="/resumes" element={<Resumes />} />
        </Routes>
      </main>
    </div>
  );
}
