# Architecture — Suivi Ma Santé (BilanMedical)

Document de référence technique. À lire en entier avant toute session de développement sur ce projet — il capture des pièges coûteux à redécouvrir.

## Vue d'ensemble

Application de suivi médical personnel/familial, avec **deux déploiements à partir du même code** :

| | Local (Electron) | Web (Vercel) |
|---|---|---|
| Usage | App de bureau sur le PC de l'utilisatrice | Site accessible à distance pour toute la famille |
| Base de données | SQLite (fichier local) | Postgres (Supabase) |
| Authentification | Aucune | Mot de passe familial unique (voir plus bas) |
| OCR (scan PDF) | Activé (tesseract.js) | Désactivé (trop lourd pour une fonction serverless) |

**Règle d'or : ne jamais dégrader le comportement local.** Toute modification du code partagé (`server/src/*.js`, `client/src/*`) doit être testée en local (voir section Tests) avant d'être poussée, pour garantir l'absence de régression sur l'app Electron.

## Modules de l'application (fonctionnalités actuelles)

- **Tableau de bord** (`/`) — vue d'ensemble, stats rapides
- **Synthèse santé** (`/synthese`) — résumé personnalisé (marqueurs hors norme, antécédents, activité physique)
- **Bilans sanguins** (`/bilans-sanguins`) — saisie manuelle ou import PDF/OCR, résumé par thème, valeurs usuelles personnalisables, import CSV des références
- **Rapports Médicaux** (`/radiologie`) — comptes-rendus d'imagerie/examens, import PDF avec extraction de texte
- **Médicaments** (`/medicaments`) — suivi des traitements (dates, posologie, durée calculée automatiquement)
- **Rendez-vous** (`/rendez-vous`) — tableau éditable, tri/filtre
- **Résumés médicaux** (`/resumes`) — notes de synthèse libres par thème/pathologie
- **Mon profil** (`/profil`) — infos personnelles, dépistages, activités physiques, et (web uniquement) section Sécurité (mot de passe, email de récupération)
- **Multi-profils** — plusieurs membres de la famille, sélection au démarrage, données cloisonnées par `profile_id`

## Démarrage en local (développement)

```bash
npm run install:all   # installe les dépendances racine + client
cd server && npm install && cd ..   # une fois : version de better-sqlite3 pour Node
npm run dev            # lance client (Vite, port 5173) + serveur (port 3001) en parallèle
```
Base SQLite créée automatiquement dans `data/bilanmedical.db` (ignoré par git). Pour un test isolé avec une base jetable, définir `DB_PATH=/chemin/vers/test.db` avant de lancer le serveur seul (`cd server && node src/index.js`).

## Packaging Electron (app de bureau)

- `electron/main.cjs` — point d'entrée Electron, sert les fichiers statiques du client buildé et démarre le serveur Express en interne
- `electron-builder.yml` — configuration du packaging (installeur Windows/Mac/Linux)
- `npm run electron:build` — build client + génère l'installeur Windows ; `electron:build:all` pour les trois plateformes
- `scripts/postinstall.js` — exécute `electron-builder install-app-deps` après `npm install`, **sauf sur Vercel** (`process.env.VERCEL` détecté) où cette étape est inutile et casserait le build (voir pièges Vercel)

## Stack

- **Backend** : Node.js ESM, Express
- **Frontend** : React 18 + Vite + React Router v6, CSS simple (pas de framework CSS)
- **Base de données** : adaptateur unique (`server/src/db/index.js`) qui bascule automatiquement :
  - `DATABASE_URL` absent → pilote SQLite (`server/src/db/sqlite.js`, better-sqlite3)
  - `DATABASE_URL` présent → pilote Postgres (`server/src/db/postgres.js`, package `postgres`)
  - Les deux exposent la même interface async `{ get, all, run, transaction }`
  - Le reste du code (`crud.js`, `blood.js`, `profiles.js`, `index.js`, `auth.js`) est 100% partagé, écrit en SQL portable (placeholders `?`, pas de `datetime('now')` inline — les timestamps sont calculés en JS)
- **Déploiement web** : Vercel, build via `vercel.json` (`buildCommand`, `outputDirectory`), fonctions serverless dans `api/`
- **Base de données web** : Supabase (Postgres managé)
- **Email transactionnel** : Resend (réinitialisation de mot de passe uniquement)

## ⚠️ Pièges Vercel découverts (lire avant de toucher à `api/`)

### 1. Une seule fonction pour toute l'API

`api/index.js` réexporte l'application Express, et la **première** règle de `vercel.json` lui envoie tout `/api/*` (l'adresse d'origine est conservée). **Pour une nouvelle route : la déclarer dans `server/src/`, sans rien ajouter dans `api/`.**

### 2. Pourquoi pas un catch-all `[...path].js`

Hors Next.js, Vercel traduit `api/[...path].js` en « **un seul** segment » : `/api/blood/catalog` donnait un 404 généré par Vercel, sans que la fonction soit appelée. L'ancienne solution (un fichier par forme de route) avait atteint la limite de 12 fonctions du plan gratuit.

### 3. Région

Les fonctions tournent à Paris (`regions: ["cdg1"]`), à côté de la base Supabase (`eu-west-3`). Chaque requête SQL est un aller-retour : éviter les requêtes dans une boucle.

### 4. Autres notes Vercel

- `middleware.js` (Vercel Routing Middleware) a été **supprimé** — l'authentification Basic Auth qu'il gérait a été remplacée par le système de login applicatif (voir section Authentification).
- `vercel.json` → `rewrites` : liste explicite des routes SPA React (`/synthese`, `/bilans-sanguins`, etc.) plutôt qu'une regex générique.
- `excludeFiles` dans `functions` exclut les dépendances OCR (tesseract.js, better-sqlite3, pdfjs-dist...) du bundle serverless — ces packages sont dans `optionalDependencies` côté `package.json` racine car ils ne compilent pas sur l'image de build Vercel (node-gyp / Python `distutils`).
- Le projet Supabase se **met en pause automatiquement après inactivité** (plan gratuit). Si une erreur de connexion DB apparaît après une période sans usage, vérifier le statut du projet (`status: INACTIVE`) et le relancer (`restore_project` côté MCP, ou bouton "Restore" dans le tableau de bord Supabase) — ça prend 1-2 min.

## Authentification web

Système de compte familial unique (pas de comptes individuels), actif uniquement quand `isVercel` (web) :

- Mot de passe haché (bcrypt) stocké dans la table Supabase `site_auth` (une seule ligne)
- Session via cookie `httpOnly` signé HMAC-SHA256 (clé `AUTH_SECRET`), valable 30 jours
- `server/src/auth.js` : toutes les actions passent par `POST /api/auth` avec un champ `action` (`login`, `logout`, `change-password`, `set-reset-email`, `forgot-password`, `reset-password`) — regroupées sur un seul chemin
- Réinitialisation par email : lien à usage unique (30 min) envoyé via Resend (`RESEND_API_KEY`). Le compte Resend gratuit sans domaine vérifié **ne peut envoyer qu'à l'adresse utilisée pour créer le compte Resend** — l'email de récupération enregistré par l'utilisatrice doit être cette même adresse.
- Table `site_auth` existe aussi dans le schéma SQLite local (pour que le code partagé ne plante pas si jamais appelé), mais n'est **jamais utilisée en local** — aucun login n'y est requis (`isVercel` gate dans `server/src/index.js`)
- Middleware `requireSession` protège tout `/api/*` sauf `/api/auth` et `/api/health`, uniquement si `isVercel`

## Migration des données locales → Supabase

Pas de script automatisé bout-en-bout fiable à ce jour : la connexion directe Postgres (pooler Supabase) échoue selon le réseau (testé : "tenant not found" sur le pooler, DNS introuvable en connexion directe, depuis le PC Windows de l'utilisatrice **et** depuis ce sandbox cloud). Processus qui a fonctionné :

1. `migration/export-json.mjs` (exécuté sur le PC de l'utilisatrice, aucune connexion réseau requise) : lit la base SQLite locale en lecture seule, écrit `migration/export.json`
2. L'utilisatrice colle le contenu du JSON dans la conversation
3. Une session Claude avec accès aux outils Supabase (`mcp__Supabase__execute_sql`) génère les `INSERT` SQL correspondants et les exécute directement via l'API de gestion Supabase (HTTPS, fiable, contrairement à la connexion Postgres directe)
4. Resynchronisation des séquences auto-incrémentées (`setval(pg_get_serial_sequence(...))`) après insertion avec IDs explicites

`migration/export-import.mjs` (script tout-en-un avec connexion Postgres directe) existe mais n'a jamais fonctionné de bout en bout à cause des problèmes réseau ci-dessus — ne pas s'y fier sans revalider la connectivité au préalable.

## Tests avant toute mise en production

Avant de pousser une modification touchant `server/src/*.js` ou `client/src/*` :

1. **Régression locale** : démarrer le serveur local (`cd server && node src/index.js`, sans `DATABASE_URL` ni `VERCEL`) et vérifier au `curl` les endpoints touchés
2. **Build client** : `cd client && npm run build` — doit réussir sans erreur
3. **Vérification visuelle** si changement CSS/layout (Playwright disponible, voir pratique utilisée dans cette conversation : rendu du CSS buildé dans une page HTML minimale, capture d'écran)
4. Pousser sur `claude/epic-thompson-q8ujca`, laisser le déploiement automatique Vercel se déclencher, vérifier `READY` sans erreur (`mcp__Vercel__get_deployment`, `mcp__Vercel__get_runtime_errors`)
5. Demander une vérification manuelle à l'utilisatrice sur l'URL stable (`bilanmedical-web.vercel.app`, jamais une URL de déploiement spécifique type `bilanmedical-xxxxx-dorsafbejaoui.vercel.app` — ces URLs sont figées et ne reflètent pas les mises à jour suivantes)

## Historique des pièges/bugs significatifs

Voir `docs/PROJECT.md` pour le journal détaillé des bugs rencontrés et corrigés.
