// Authentification de l'application web (Vercel uniquement — l'app locale
// n'utilise jamais ce module, voir le garde-fou isVercel dans index.js).
//
// Un seul compte familial partagé (identifiant unique). Le mot de passe est
// stocké haché (bcrypt) dans la table Supabase `site_auth`. La session est un
// jeton signé (HMAC-SHA256) posé en cookie httpOnly — pas de bibliothèque
// JWT, juste une signature maison suffisante pour ce besoin.
//
// Le jeton contient la version de session (`site_auth.session_version`).
// Changer le mot de passe augmente cette version : tous les anciens cookies
// sont alors refusés.
import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Resend } from 'resend';
import db from './db/index.js';
import { EMAIL_LIMIT, PASSWORD_LIMIT, clearAttempts, takeAttempt } from './limits.js';

const router = Router();

const SESSION_COOKIE = 'bms_session';
const SESSION_DAYS = 30;
// Prouve seulement que cet appareil s'est déjà connecté (voir limits.js). Ne
// donne aucun accès, et reste en place après une déconnexion.
const DEVICE_COOKIE = 'bms_device';
const DEVICE_DAYS = 365;
const RESET_TOKEN_MINUTES = 30;
// Durée fixe de la réponse à « mot de passe oublié », envoi d'email ou non.
const FORGOT_RESPONSE_MS = 1500;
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

function cookie(name, value, days) {
  return `${name}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${days * 24 * 60 * 60}`;
}

function signedCookie(name, payload, days) {
  return cookie(name, sign({ ...payload, exp: Date.now() + days * 24 * 60 * 60 * 1000 }), days);
}

function deviceCookie(req) {
  return signedCookie(DEVICE_COOKIE, { device: knownDevice(req) || crypto.randomUUID() }, DEVICE_DAYS);
}

function openSession(req, res, version) {
  res.setHeader('Set-Cookie', [signedCookie(SESSION_COOKIE, { v: version }, SESSION_DAYS), deviceCookie(req)]);
}

function knownDevice(req) {
  return verify(parseCookies(req)[DEVICE_COOKIE])?.device || null;
}

async function getAuthRow() {
  return db.get('SELECT * FROM site_auth ORDER BY id LIMIT 1');
}

// Une erreur de base remonte à l'appelant : elle ne vaut jamais « connecté ».
async function hasSession(req) {
  const session = verify(parseCookies(req)[SESSION_COOKIE]);
  if (!Number.isInteger(session?.v)) return false;
  const row = await getAuthRow();
  return !!row && session.v === row.session_version;
}

// Middleware exporté : protège toutes les routes /api/* (sauf /api/auth et
// /api/health) sur le déploiement web. Doit être monté uniquement si isVercel.
export async function requireSession(req, res, next) {
  // `reason` permet à l'écran de distinguer ce refus d'un mauvais mot de passe.
  if (!(await hasSession(req))) return res.status(401).json({ error: 'Non authentifié', reason: 'session' });
  next();
}

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const filled = (value) => typeof value === 'string' && value !== '';

async function sendResetLink() {
  const row = await getAuthRow();
  if (!row?.reset_email || !process.env.RESEND_API_KEY) return;
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000).toISOString();
  // Seule l'empreinte est gardée : lire la base ne permet pas d'utiliser le lien.
  await db.run('UPDATE site_auth SET reset_token = ?, reset_token_expires = ? WHERE id = ?', [hashToken(token), expires, row.id]);
  const resetUrl = `${APP_URL}/reinitialiser-mot-de-passe?token=${token}`;
  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({
    from: 'Suivi Ma Santé <onboarding@resend.dev>',
    to: row.reset_email,
    subject: 'Réinitialisation du mot de passe — Suivi Ma Santé',
    html: `<p>Une réinitialisation du mot de passe a été demandée.</p>
                 <p><a href="${resetUrl}">Cliquez ici pour choisir un nouveau mot de passe</a> (lien valable ${RESET_TOKEN_MINUTES} minutes).</p>
                 <p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>`,
  });
}

router.get('/', async (req, res) => {
  res.json({ authenticated: await hasSession(req) });
});

router.post('/', async (req, res) => {
  const { action } = req.body || {};

  if (action === 'login') {
    const { password } = req.body;
    if (!filled(password)) return res.status(400).json({ error: 'Mot de passe requis' });
    const refund = await takeAttempt(req, PASSWORD_LIMIT, knownDevice(req));
    const row = await getAuthRow();
    if (!row || !(await bcrypt.compare(password, row.password_hash))) {
      return res.status(401).json({ error: 'Mot de passe incorrect' });
    }
    await refund();
    openSession(req, res, row.session_version);
    return res.json({ ok: true });
  }

  if (action === 'logout') {
    res.setHeader('Set-Cookie', cookie(SESSION_COOKIE, '', 0));
    return res.json({ ok: true });
  }

  if (action === 'change-password') {
    if (!(await hasSession(req))) return res.status(401).json({ error: 'Non authentifié', reason: 'session' });
    const { currentPassword, newPassword } = req.body;
    if (!filled(currentPassword) || !filled(newPassword)) return res.status(400).json({ error: 'Champs requis' });
    if (newPassword.length < 8) return res.status(400).json({ error: 'Le nouveau mot de passe doit faire au moins 8 caractères' });
    const refund = await takeAttempt(req, PASSWORD_LIMIT, knownDevice(req));
    const row = await getAuthRow();
    if (!row || !(await bcrypt.compare(currentPassword, row.password_hash))) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect' });
    }
    await refund();
    const hash = await bcrypt.hash(newPassword, 10);
    // La condition sur l'ancien mot de passe départage deux changements simultanés.
    const updated = await db.get(
      `UPDATE site_auth SET password_hash = ?, session_version = session_version + 1,
         reset_token = NULL, reset_token_expires = NULL, updated_at = ?
       WHERE id = ? AND password_hash = ? RETURNING session_version`,
      [hash, new Date().toISOString(), row.id, row.password_hash]
    );
    if (!updated) return res.status(409).json({ error: "Le mot de passe vient d'être changé sur un autre appareil. Reconnectez-vous." });
    openSession(req, res, updated.session_version);
    return res.json({ ok: true });
  }

  if (action === 'set-reset-email') {
    if (!(await hasSession(req))) return res.status(401).json({ error: 'Non authentifié', reason: 'session' });
    const { email } = req.body;
    if (!email || !email.includes('@')) return res.status(400).json({ error: 'Email invalide' });
    const row = await getAuthRow();
    await db.run('UPDATE site_auth SET reset_email = ? WHERE id = ?', [email, row.id]);
    return res.json({ ok: true });
  }

  if (action === 'forgot-password') {
    // Compté dans tous les cas, avant de savoir si un email existe.
    await takeAttempt(req, EMAIL_LIMIT, knownDevice(req));
    // Réponse identique, et de même durée, que l'email soit configuré ou non,
    // pour ne pas laisser deviner si un email de récupération existe.
    const sending = sendResetLink().catch((err) => console.error('Échec envoi email de réinitialisation :', err));
    // Si l'envoi est plus long que la réponse, Vercel le laisse se terminer.
    const { waitUntil } = await import('@vercel/functions');
    waitUntil(sending);
    await new Promise((resolve) => setTimeout(resolve, FORGOT_RESPONSE_MS));
    return res.json({ ok: true, message: 'Si un email de récupération est configuré, un lien a été envoyé.' });
  }

  if (action === 'reset-password') {
    const { token, newPassword } = req.body;
    if (!filled(token) || !filled(newPassword)) return res.status(400).json({ error: 'Champs requis' });
    if (newPassword.length < 8) return res.status(400).json({ error: 'Le nouveau mot de passe doit faire au moins 8 caractères' });
    const tokenHash = hashToken(token);
    const row = await db.get('SELECT * FROM site_auth WHERE reset_token = ?', [tokenHash]);
    if (!row || !row.reset_token_expires || new Date(row.reset_token_expires) < new Date()) {
      return res.status(400).json({ error: 'Lien invalide ou expiré' });
    }
    const hash = await bcrypt.hash(newPassword, 10);
    // La condition sur le lien garantit l'usage unique, même simultané.
    const { changes } = await db.run(
      `UPDATE site_auth SET password_hash = ?, session_version = session_version + 1,
         reset_token = NULL, reset_token_expires = NULL, updated_at = ?
       WHERE id = ? AND reset_token = ?`,
      [hash, new Date().toISOString(), row.id, tokenHash]
    );
    if (!changes) return res.status(400).json({ error: 'Lien invalide ou expiré' });
    // Le lien reçu par email vaut preuve : cet appareil devient connu, et ses
    // essais ratés sont oubliés.
    await clearAttempts(req, PASSWORD_LIMIT, knownDevice(req));
    res.setHeader('Set-Cookie', deviceCookie(req));
    return res.json({ ok: true });
  }

  return res.status(400).json({ error: 'Action inconnue' });
});

export default router;
