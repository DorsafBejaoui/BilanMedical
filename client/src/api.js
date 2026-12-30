// Petit client HTTP pour l'API BilanMedical
const PROFILE_KEY = 'bms_current_profile_id';

export function getCurrentProfileId() {
  const v = localStorage.getItem(PROFILE_KEY);
  return v ? Number(v) : null;
}

export function setCurrentProfileId(id) {
  if (id == null) localStorage.removeItem(PROFILE_KEY);
  else localStorage.setItem(PROFILE_KEY, String(id));
}

// Émis quand la session du site a expiré : App.jsx revient à la connexion.
export const SESSION_EXPIRED = 'bms:session-expired';

// Vercel refuse les envois de plus de 4,5 Mo ; l'app locale n'a pas cette limite.
const WEB_MAX_UPLOAD = 4.3 * 1024 * 1024;
let isWeb = false;

async function fail(res, path) {
  const msg = await res.json().catch(() => ({}));
  // Sur /auth, un 401 peut aussi vouloir dire « mauvais mot de passe ».
  if (res.status === 401 && (msg.reason === 'session' || !path.startsWith('/auth'))) window.dispatchEvent(new Event(SESSION_EXPIRED));
  const fallback = { 413: 'Fichier trop volumineux', 429: 'Trop de tentatives. Réessayez dans quelques minutes.' };
  throw new Error(msg.error || fallback[res.status] || `Erreur ${res.status}`);
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const profileId = getCurrentProfileId();
  if (profileId) headers['X-Profile-Id'] = String(profileId);

  const res = await fetch(`/api${path}`, {
    headers,
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) await fail(res, path);
  if (res.status === 204) return null;
  return res.json();
}

// Variante pour les requêtes multipart (FormData) : même en-tête de profil,
// sans Content-Type (laissé au navigateur pour la boundary).
async function uploadRequest(path, formData) {
  if (isWeb && formData.get('file')?.size > WEB_MAX_UPLOAD) {
    throw new Error("Fichier trop volumineux pour le site (4 Mo maximum). Importez-le depuis l'application de votre PC.");
  }
  const headers = {};
  const profileId = getCurrentProfileId();
  if (profileId) headers['X-Profile-Id'] = String(profileId);
  const res = await fetch(`/api${path}`, { method: 'POST', headers, body: formData });
  if (!res.ok) await fail(res, path);
  return res.json();
}

export const api = {
  health: async () => {
    const h = await request('/health');
    isWeb = !!h.authRequired;
    return h;
  },
  // Télécharge une sauvegarde de toutes les données (tous les profils).
  downloadBackup: async () => {
    const res = await fetch('/api/export');
    if (!res.ok) await fail(res, '/export');
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = `suivi-ma-sante-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  },
  auth: {
    status: () => request('/auth'),
    login: (password) => request('/auth', { method: 'POST', body: { action: 'login', password } }),
    logout: () => request('/auth', { method: 'POST', body: { action: 'logout' } }),
    changePassword: (currentPassword, newPassword) =>
      request('/auth', { method: 'POST', body: { action: 'change-password', currentPassword, newPassword } }),
    setResetEmail: (email) => request('/auth', { method: 'POST', body: { action: 'set-reset-email', email } }),
    forgotPassword: () => request('/auth', { method: 'POST', body: { action: 'forgot-password' } }),
    resetPassword: (token, newPassword) =>
      request('/auth', { method: 'POST', body: { action: 'reset-password', token, newPassword } }),
  },
  profiles: {
    list: () => request('/profiles'),
    create: (body) => request('/profiles', { method: 'POST', body }),
    update: (id, body) => request(`/profiles/${id}`, { method: 'PUT', body }),
    remove: (id) => request(`/profiles/${id}`, { method: 'DELETE' }),
  },
  list: (resource) => request(`/${resource}`),
  get: (resource, id) => request(`/${resource}/${id}`),
  create: (resource, body) => request(`/${resource}`, { method: 'POST', body }),
  update: (resource, id, body) => request(`/${resource}/${id}`, { method: 'PUT', body }),
  remove: (resource, id) => request(`/${resource}/${id}`, { method: 'DELETE' }),
  stats: () => request('/stats'),
  series: (type) => request(`/measurements/series/${type}`),
  profile: {
    get: () => request('/profile'),
    update: (body) => request('/profile', { method: 'PUT', body }),
    activities: {
      list: () => request('/profile/activities'),
      add: (body) => request('/profile/activities', { method: 'POST', body }),
      remove: (id) => request(`/profile/activities?id=${id}`, { method: 'DELETE' }),
    },
  },
  synthesis: () => request('/synthesis'),
  blood: {
    catalog: () => request('/blood/catalog'),
    tests: () => request('/blood/tests'),
    summary: () => request('/blood/summary'),
    create: (body) => request('/blood/tests', { method: 'POST', body }),
    update: (id, body) => request(`/blood/tests/${id}`, { method: 'PUT', body }),
    remove: (id) => request(`/blood/tests/${id}`, { method: 'DELETE' }),
    references: {
      list: () => request('/blood/references'),
      update: (marker, body) => request(`/blood/references/${encodeURIComponent(marker)}`, { method: 'PUT', body }),
      remove: (marker) => request(`/blood/references/${encodeURIComponent(marker)}`, { method: 'DELETE' }),
      importCsv: async (file) => {
        const fd = new FormData();
        fd.append('file', file);
        return uploadRequest('/blood/references/import', fd);
      },
    },
    importPdf: async (file) => {
      const fd = new FormData();
      fd.append('file', file);
      return uploadRequest('/blood/import', fd);
    },
  },
  radiology: {
    list: () => request('/radiology'),
    create: (body) => request('/radiology', { method: 'POST', body }),
    update: (id, body) => request(`/radiology/${id}`, { method: 'PUT', body }),
    remove: (id) => request(`/radiology/${id}`, { method: 'DELETE' }),
    importPdf: async (file) => {
      const fd = new FormData();
      fd.append('file', file);
      return uploadRequest('/radiology/import', fd);
    },
  },
};
