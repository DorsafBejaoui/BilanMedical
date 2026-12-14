// Protection par mot de passe unique partagé pour le déploiement web
// (Vercel). N'existe pas / n'est jamais exécuté en local (Electron) :
// Vercel est seul à charger ce fichier.
//
// SITE_PASSWORD est définie dans les variables d'environnement du projet
// Vercel. L'authentification HTTP Basic affiche la popup native du
// navigateur — aucune page de connexion à construire.
import { next } from '@vercel/functions';

export const config = {
  runtime: 'nodejs',
  // S'applique à tout sauf les assets statiques du build Vite (hashés, donc
  // sans risque à mettre en cache public sans ré-authentification).
  matcher: ['/((?!assets/).*)'],
};

export default function middleware(request) {
  const password = process.env.SITE_PASSWORD;
  // Garde-fou : si la variable n'est pas configurée, on bloque plutôt que
  // de laisser l'application grande ouverte par erreur de configuration.
  if (!password) {
    return new Response('Configuration manquante (SITE_PASSWORD).', { status: 500 });
  }

  const expected = 'Basic ' + Buffer.from(`:${password}`).toString('base64');
  const auth = request.headers.get('authorization');

  if (auth === expected) return next();

  return new Response('Authentification requise.', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Suivi Ma Sante"' },
  });
}
