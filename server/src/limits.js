// Limitation des tentatives sur la connexion du site (web uniquement).
//
// Les compteurs sont en base : sur Vercel, la mémoire d'une fonction n'est ni
// partagée ni durable. Chaque compteur couvre une période fixe ; un essai
// refusé ne la prolonge pas, donc un blocage se termine toujours tout seul.
import crypto from 'crypto';
import { isIP } from 'net';
import db from './db/index.js';

const MINUTE = 60 * 1000;

// `each` : par adresse IP, et par appareil connu. `global` : tous les
// appareils INCONNUS réunis. Un appareil déjà connecté une fois a ses propres
// compteurs : les essais d'inconnus, même sur la même adresse, ne le bloquent pas.
export const PASSWORD_LIMIT = { name: 'password', each: 10, global: 50, period: 15 * MINUTE };
// 4 emails par heure au total, pour rester sous le quota gratuit de Resend.
export const EMAIL_LIMIT = { name: 'email', each: 3, global: 4, period: 60 * MINUTE };

// Adresse du visiteur. Seul cet en-tête est lu : c'est Vercel qui l'écrit, et
// un proxy placé devant ne le modifie pas (vercel.com/docs/headers/request-headers).
// S'il manque, tout le monde partage le même compteur.
function clientAddress(req) {
  const ip = String(req.headers['x-vercel-forwarded-for'] || '').trim().toLowerCase();
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1];
  if (isIP(ip) !== 6) return isIP(ip) ? ip : 'inconnue';
  // IPv6 : un abonné dispose d'un réseau /64 entier, compté comme une adresse.
  const [head, tail] = ip.split('::').map((part) => (part ? part.split(':') : []));
  const groups = tail ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail] : head;
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':');
}

// Les adresses ne sont pas enregistrées en clair, seulement une empreinte.
function counterKey(limit, kind, value) {
  const hash = crypto.createHmac('sha256', process.env.AUTH_SECRET).update(`${kind}:${value}`).digest('base64url');
  return `${limit.name}:${kind}:${hash}`;
}

// Compte un essai en UNE requête : deux essais simultanés ne peuvent pas lire
// la même valeur. Renvoie le nombre d'essais et la fin de la période.
async function hit(key, period) {
  const now = Date.now();
  const row = await db.get(
    `INSERT INTO auth_limits (key, hits, reset_at) VALUES (?, 1, ?)
     ON CONFLICT (key) DO UPDATE SET
       hits = CASE WHEN auth_limits.reset_at <= ? THEN 1 ELSE auth_limits.hits + 1 END,
       reset_at = CASE WHEN auth_limits.reset_at <= ? THEN excluded.reset_at ELSE auth_limits.reset_at END
     RETURNING hits, reset_at`,
    [key, now + period, now, now]
  );
  const hits = Number(row.hits);
  // Nouvelle période : l'occasion d'effacer les compteurs périmés.
  if (hits === 1) await db.run('DELETE FROM auth_limits WHERE reset_at <= ?', [now]);
  return { hits, resetAt: Number(row.reset_at) };
}

// Compteurs propres au visiteur (sans le total des inconnus).
function ownKeys(req, limit, device) {
  const ip = clientAddress(req);
  return device
    ? [counterKey(limit, 'known-ip', ip), counterKey(limit, 'device', device)]
    : [counterKey(limit, 'ip', ip)];
}

// À appeler AVANT de vérifier un mot de passe ou d'envoyer un email.
// `device` : identifiant d'un appareil déjà connecté une fois, sinon null.
// Renvoie `refund`, qui rend l'essai quand il était légitime.
export async function takeAttempt(req, limit, device) {
  const counters = ownKeys(req, limit, device).map((key) => [key, limit.each]);
  if (!device) counters.push([counterKey(limit, 'global', ''), limit.global]);

  const taken = [];
  const refund = async () => {
    for (const key of taken) await db.run('UPDATE auth_limits SET hits = hits - 1 WHERE key = ? AND hits > 0', [key]);
  };
  for (const [key, max] of counters) {
    const { hits, resetAt } = await hit(key, limit.period);
    if (hits > max) {
      // Refusé par ce compteur : l'essai n'a pas eu lieu pour les précédents.
      await refund();
      throw tooManyAttempts(resetAt);
    }
    taken.push(key);
  }
  return refund;
}

// Repart de zéro pour ce visiteur, une fois son identité prouvée par email.
export async function clearAttempts(req, limit, device) {
  for (const key of ownKeys(req, limit, device)) await db.run('DELETE FROM auth_limits WHERE key = ?', [key]);
}

function tooManyAttempts(resetAt) {
  const seconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
  const minutes = Math.ceil(seconds / 60);
  return Object.assign(new Error(`Trop de tentatives. Réessayez dans ${minutes} minute${minutes > 1 ? 's' : ''}.`), {
    status: 429,
    expose: true,
    retryAfter: seconds,
  });
}
