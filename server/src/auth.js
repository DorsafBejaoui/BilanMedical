// Authentification de l'application web (Vercel uniquement — l'app locale
// n'utilise jamais ce module, voir le garde-fou isVercel dans index.js).
//
// Un seul compte familial partagé (identifiant unique). Le mot de passe est
// stocké haché (bcrypt) dans la table Supabase `site_auth`. La session est un
// jeton signé (HMAC-SHA256) posé en cookie httpOnly — pas de bibliothèque
// JWT, juste une signature maison suffisante pour ce besoin.
import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Resend } from 'resend';
import db from './db/index.js';

const router = Router();

const SESSION_COOKIE = 'bms_session';
const SESSION_DAYS = 30;
const RESET_TOKEN_MINUTES = 30;
// Adresse du site mise dans les emails. Elle est fixée côté serveur et ne doit
// jamais être déduite de la requête reçue (en-têtes Origin, Host…).
const APP_URL = process.env.APP_URL || 'https://bilanmedical-web.vercel.app';

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET manquant');
  return secret;
}

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verify(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', getSecret()).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8'));
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie;
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    cookies[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return cookies;
}

function setSessionCookie(res) {
  const token = sign({ exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000 });
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 24 * 60 * 60}`
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`);
}

// Middleware exporté : protège toutes les routes /api/* (sauf /api/auth et
// /api/health) sur le déploiement web. Doit être monté uniquement si isVercel.
export function requireSession(req, res, next) {
  const cookies = parseCookies(req);
  const session = verify(cookies[SESSION_COOKIE]);
  if (!session) return res.status(401).json({ error: 'Non authentifié' });
  next();
}

async function getAuthRow() {
  return db.get('SELECT * FROM site_auth ORDER BY id LIMIT 1');
}

router.get('/', async (req, res) => {
  const cookies = parseCookies(req);
  const session = verify(cookies[SESSION_COOKIE]);
  res.json({ authenticated: !!session });
});

router.post('/', async (req, res) => {
  const { action } = req.body || {};

  if (action === 'login') {
    const { password } = req.body;
    if (!password) return res.status(400).json({ error: 'Mot de passe requis' });
    const row = await getAuthRow();
    if (!row || !(await bcrypt.compare(password, row.password_hash))) {
      return res.status(401).json({ error: 'Mot de passe incorrect' });
    }
    setSessionCookie(res);
    return res.json({ ok: true });
  }

  if (action === 'logout') {
    clearSessionCookie(res);
    return res.json({ ok: true });
  }

  if (action === 'change-password') {
    const cookies = parseCookies(req);
    if (!verify(cookies[SESSION_COOKIE])) return res.status(401).json({ error: 'Non authentifié' });
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Champs requis' });
    if (newPassword.length < 8) return res.status(400).json({ error: 'Le nouveau mot de passe doit faire au moins 8 caractères' });
    const row = await getAuthRow();
    if (!row || !(await bcrypt.compare(currentPassword, row.password_hash))) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect' });
    }
    const hash = await bcrypt.hash(newPassword, 10);
    await db.run('UPDATE site_auth SET password_hash = ?, updated_at = ? WHERE id = ?', [hash, new Date().toISOString(), row.id]);
    return res.json({ ok: true });
  }

  if (action === 'set-reset-email') {
    const cookies = parseCookies(req);
    if (!verify(cookies[SESSION_COOKIE])) return res.status(401).json({ error: 'Non authentifié' });
    const { email } = req.body;
    if (!email || !email.includes('@')) return res.status(400).json({ error: 'Email invalide' });
    const row = await getAuthRow();
    await db.run('UPDATE site_auth SET reset_email = ? WHERE id = ?', [email, row.id]);
    return res.json({ ok: true });
  }

  if (action === 'forgot-password') {
    const row = await getAuthRow();
    // Réponse identique que l'email soit configuré ou non, pour ne pas
    // laisser deviner si un email de récupération existe.
    if (row?.reset_email && process.env.RESEND_API_KEY) {
      const token = crypto.randomBytes(32).toString('hex');
      const expires = new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000).toISOString();
      await db.run('UPDATE site_auth SET reset_token = ?, reset_token_expires = ? WHERE id = ?', [token, expires, row.id]);
      const resetUrl = `${APP_URL}/reinitialiser-mot-de-passe?token=${token}`;
      try {
        const resend = new Resend(process.env.RESEND_API_KEY);
        await resend.emails.send({
          from: 'Suivi Ma Santé <onboarding@resend.dev>',
          to: row.reset_email,
          subject: 'Réinitialisation du mot de passe — Suivi Ma Santé',
          html: `<p>Une réinitialisation du mot de passe a été demandée.</p>
                 <p><a href="${resetUrl}">Cliquez ici pour choisir un nouveau mot de passe</a> (lien valable ${RESET_TOKEN_MINUTES} minutes).</p>
                 <p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>`,
        });
      } catch (err) {
        console.error('Échec envoi email de réinitialisation :', err);
      }
    }
    return res.json({ ok: true, message: 'Si un email de récupération est configuré, un lien a été envoyé.' });
  }

  if (action === 'reset-password') {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) return res.status(400).json({ error: 'Champs requis' });
    if (newPassword.length < 8) return res.status(400).json({ error: 'Le nouveau mot de passe doit faire au moins 8 caractères' });
    const row = await db.get('SELECT * FROM site_auth WHERE reset_token = ?', [token]);
    if (!row || !row.reset_token_expires || new Date(row.reset_token_expires) < new Date()) {
      return res.status(400).json({ error: 'Lien invalide ou expiré' });
    }
    const hash = await bcrypt.hash(newPassword, 10);
    await db.run(
      'UPDATE site_auth SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL, updated_at = ? WHERE id = ?',
      [hash, new Date().toISOString(), row.id]
    );
    return res.json({ ok: true });
  }

  return res.status(400).json({ error: 'Action inconnue' });
});

export default router;
