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
npm run install:all   # installe les dépendances racine + client + serveur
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
- Session via cookie `httpOnly` signé HMAC-SHA256 (clé `AUTH_SECRET`), valable 30 jours. Il contient la version de session (`site_auth.session_version`), comparée à la base à chaque requête : changer ou réinitialiser le mot de passe l'augmente et déconnecte tous les autres appareils. Si la base ne répond pas, l'accès est refusé
- Tentatives limitées (`server/src/limits.js`), avec une réponse 429 qui dit quand réessayer :

  | | Par adresse IP | Par appareil connu | Total des appareils inconnus |
  |---|---|---|---|
  | Mot de passe (connexion et changement) | 10 par 15 min | 10 par 15 min | 50 par 15 min |
  | Demande d'email de réinitialisation | 3 par heure | 3 par heure | 4 par heure |

  - Un « appareil connu » s'est déjà connecté une fois : le cookie signé `bms_device` (1 an) le prouve, sans donner aucun accès. Il échappe au total, pour que des essais venus d'inconnus ne bloquent pas la famille. Compromis : pendant une telle attaque, un appareil **neuf** doit attendre la fin de la période, ou utiliser un lien de réinitialisation
  - Un essai réussi est rendu ; un essai refusé ne prolonge pas l'attente
  - Compteurs dans la table `auth_limits` (la mémoire d'une fonction Vercel n'est ni partagée ni durable), en une seule requête SQL par compteur. Adresses IP gardées sous forme d'empreinte ; lignes périmées effacées au fil de l'eau
  - Adresse lue uniquement dans `x-vercel-forwarded-for`, écrit par Vercel ([documentation](https://vercel.com/docs/headers/request-headers)). Un réseau IPv6 /64 compte pour une adresse
  - Débloquer tout de suite : `delete from auth_limits;` dans Supabase, sans conséquence
- `server/src/auth.js` : toutes les actions passent par `POST /api/auth` avec un champ `action` (`login`, `logout`, `change-password`, `set-reset-email`, `forgot-password`, `reset-password`) — regroupées sur un seul chemin
- Réinitialisation par email : lien à usage unique (30 min) envoyé via Resend (`RESEND_API_KEY`) ; seule son empreinte SHA-256 est en base. La réponse et sa durée (1,5 s) sont les mêmes qu'un email soit enregistré ou non. Le compte Resend gratuit sans domaine vérifié **ne peut envoyer qu'à l'adresse utilisée pour créer le compte Resend** — l'email de récupération enregistré par l'utilisatrice doit être cette même adresse.
- Les tables `site_auth` et `auth_limits` existent aussi dans le schéma SQLite local (pour que le code partagé ne plante pas si jamais appelé), mais ne sont **jamais utilisées en local** — aucun login n'y est requis (`isVercel` gate dans `server/src/index.js`)
- Middleware `requireSession` protège tout `/api/*` sauf `/api/auth` et `/api/health`, uniquement si `isVercel`

## Migration des données locales → Supabase

Pas de script automatisé bout-en-bout fiable à ce jour : la connexion directe Postgres (pooler Supabase) échoue selon le réseau (testé : "tenant not found" sur le pooler, DNS introuvable en connexion directe, depuis le PC Windows de l'utilisatrice **et** depuis ce sandbox cloud). Processus qui a fonctionné :

1. `migration/export-json.mjs` (exécuté sur le PC de l'utilisatrice, aucune connexion réseau requise) : lit la base SQLite locale en lecture seule, écrit `migration/export.json`
2. L'utilisatrice colle le contenu du JSON dans la conversation
3. Une session Claude avec accès aux outils Supabase (`mcp__Supabase__execute_sql`) génère les `INSERT` SQL correspondants et les exécute directement via l'API de gestion Supabase (HTTPS, fiable, contrairement à la connexion Postgres directe)
4. Resynchronisation des séquences auto-incrémentées (`setval(pg_get_serial_sequence(...))`) après insertion avec IDs explicites

`migration/export-import.mjs` (script tout-en-un avec connexion Postgres directe) existe mais n'a jamais fonctionné de bout en bout à cause des problèmes réseau ci-dessus — ne pas s'y fier sans revalider la connectivité au préalable.

## Tests avant toute mise en production

```bash
npm test               # configuration de l'app du PC : SQLite, sans connexion
npm run test:web       # configuration du site : Postgres jetable, session obligatoire
npm run build:client
```

- `test/aide/serveur.js` démarre la vraie application sur une base jetable. Il ignore `DATABASE_URL` et refuse toute base qui n'est pas sur la machine.
- `scripts/tests-web.sh` utilise le Postgres installé dans les sessions cloud et chez GitHub.
- Ces commandes sont rejouées par `.github/workflows/ci.yml` sur chaque pull request, y compris avec la version de Node de Vercel.
- `scripts/verifier-site.mjs` contrôle le site en ligne après chaque publication, sans se connecter. Depuis une session cloud, le réseau peut refuser l'adresse du site : lire alors le résultat sur GitHub (`apres-mise-en-ligne`).
- Ce que les tests ne voient pas : l'apparence des écrans, l'OCR, le schéma réel de Supabase.

Le déroulé complet d'un ticket est dans [l'usine](base/usine.md).

## Historique des pièges/bugs significatifs

Voir `docs/PROJECT.md` pour le journal détaillé des bugs rencontrés et corrigés.
