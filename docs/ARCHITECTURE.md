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

### 1. Limite de 12 fonctions serverless (plan Hobby)

Le plan gratuit Vercel refuse un déploiement avec plus de 12 fichiers sous `api/` (chaque fichier = une fonction). **Avant d'ajouter un nouveau fichier dans `api/`, vérifier le compte actuel** :
```bash
find api -name "*.js" | wc -l
```
Si on approche la limite, regrouper des routes sœurs dans un même fichier (voir piège n°2) plutôt que d'en créer un nouveau.

### 2. Le catch-all dynamique `[...path].js` ne fonctionne QUE pour les chemins à 1 segment

C'est le piège le plus coûteux de ce projet (plusieurs heures de diagnostic). Un fichier catch-all Vercel comme `api/[...path].js` ou `api/blood/[...path].js` **capture correctement un tableau de longueur 1** (ex. `/api/appointments` → `["appointments"]`) mais **échoue silencieusement** (404 `NOT_FOUND` généré par Vercel lui-même, la fonction n'est jamais invoquée) dès que le tableau capturé a une longueur ≥ 2, **et aussi pour une longueur 0** (catch-all optionnel `[[...path]].js` sur son cas "zéro segment").

**Conséquence pratique** : chaque route a son propre fichier Vercel, positionné pour que la capture dynamique à cet endroit précis ne dépasse jamais 1 segment :
- Chemin purement littéral (peu importe sa profondeur, ex. `/api/blood/references/import`) → **toujours sûr**, aucune capture
- Chemin avec un seul paramètre dynamique terminal (ex. `/api/appointments/:id`) → fichier `api/appointments/[id].js` (bracket simple, capture scalaire, pas un tableau)
- Groupe de routes sœurs à un seul segment dynamique possible à cette position (ex. `/api/blood/references/:marker` et `/api/blood/references/import`) → catch-all optionnel `api/blood/references/[[...rest]].js`, **à condition que la capture reste à 0 ou 1 segment à chaque appel**

Ne jamais créer un fichier catch-all censé absorber 2+ segments ou tout un sous-arbre de routes — il ne sera jamais déclenché par Vercel.

### 3. Structure actuelle de `api/` (11 fichiers + fallback)

```
api/[...path].js                        — fallback : tous les chemins /api/X à 1 segment
                                           (appointments, measurements, profiles, summaries,
                                           medications, radiology, stats, profile, synthesis,
                                           health, auth — listes/actions racine)
api/profiles/[id].js                    — édition/suppression d'un profil familial
api/appointments/[id].js
api/measurements/[id].js
api/measurements/series/[type].js       — données du graphique tableau de bord
api/medications/[id].js
api/summaries/[id].js
api/blood/[[...rest]].js                — catalog, tests (liste), summary, references (liste), import
api/blood/tests/[id].js                 — édition/suppression d'un bilan sanguin
api/blood/references/[[...rest]].js     — :marker (édition/suppression) + import (CSV)
api/profile/activities.js               — liste/ajout/suppression (suppression via ?id=, PAS /:id)
api/radiology/[[...rest]].js            — :id (édition/suppression) + import (PDF)
```

Si une nouvelle route à 2+ segments dynamiques est nécessaire et qu'on est déjà à 11-12 fichiers, **privilégier un paramètre de requête (`?id=...`) plutôt qu'un segment d'URL** pour rester sur un chemin littéral géré par le fallback racine — c'est ce qui a été fait pour `/api/profile/activities` (suppression via `DELETE /api/profile/activities?id=5`).

### 4. Autres notes Vercel

- `middleware.js` (Vercel Routing Middleware) a été **supprimé** — l'authentification Basic Auth qu'il gérait a été remplacée par le système de login applicatif (voir section Authentification). Il comptait dans le quota des 12 fonctions ; sa suppression a permis de réintroduire `profiles/[id].js`.
- `vercel.json` → `rewrites` : liste explicite des routes SPA React (`/synthese`, `/bilans-sanguins`, etc.) plutôt qu'une regex générique — ne semble pas être la cause du piège n°2 (testé), mais plus sûr et plus lisible.
- `excludeFiles` dans `functions.api/**` exclut les dépendances OCR (tesseract.js, better-sqlite3, pdfjs-dist...) du bundle serverless — ces packages sont dans `optionalDependencies` côté `package.json` racine car ils ne compilent pas sur l'image de build Vercel (node-gyp / Python `distutils`).
- Le projet Supabase se **met en pause automatiquement après inactivité** (plan gratuit). Si une erreur de connexion DB apparaît après une période sans usage, vérifier le statut du projet (`status: INACTIVE`) et le relancer (`restore_project` côté MCP, ou bouton "Restore" dans le tableau de bord Supabase) — ça prend 1-2 min.

## Authentification web

Système de compte familial unique (pas de comptes individuels), actif uniquement quand `isVercel` (web) :

- Mot de passe haché (bcrypt) stocké dans la table Supabase `site_auth` (une seule ligne)
- Session via cookie `httpOnly` signé HMAC-SHA256 (clé `AUTH_SECRET`), valable 30 jours
- `server/src/auth.js` : toutes les actions passent par `POST /api/auth` avec un champ `action` (`login`, `logout`, `change-password`, `set-reset-email`, `forgot-password`, `reset-password`) — volontairement regroupées sur un seul chemin littéral pour ne pas consommer de fonctions Vercel supplémentaires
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
