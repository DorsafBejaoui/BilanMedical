# Suivi Ma Santé

Application médicale familiale. Un seul code pour deux usages : le **site** (Vercel + Supabase Postgres), qui fait foi, et l'**app du PC** (SQLite).

L'utilisatrice n'est pas développeuse (elle débute en Python ; ici c'est du JavaScript). Répondre en français, simplement ; expliquer tout mot technique. Son PC est sous Windows : commandes en syntaxe `cmd.exe`.

## Règles absolues

- **Dépôt public** : ni secret, ni donnée médicale ou personnelle, ni détail de faille non corrigée, nulle part (code, tests, docs, commits, pull requests).
- **Ne jamais lire les données de santé réelles** (Supabase, `data/`, exports). Pour essayer : données inventées, base jetable.
- **Ne jamais dégrader l'app du PC** ni toucher aux données locales.
- **`claude/epic-thompson-q8ujca` est la production** : tout ce qui y entre part en ligne. Travailler sur `claude/ticket-N-sujet`, puis pull request, et vérification `ci` verte avant de fusionner. Jamais de push direct, même si GitHub l'accepte.
- Publier (fusionner), changer le schéma en ligne ou un réglage Vercel, Supabase ou GitHub : seulement avec l'accord de l'utilisatrice.

## Commandes

| | |
|---|---|
| `npm test` | Tests, configuration de l'app du PC (SQLite) |
| `npm run test:web` | Mêmes tests, configuration du site (Postgres jetable + connexion) |
| `npm run build:client` | Construction de l'interface |
| `DB_PATH=/tmp/essai.db node server/src/index.js` | Serveur seul, base jetable. Sans `DB_PATH`, il écrit dans les vraies données |

En session cloud, tout est installé au démarrage. Sinon : `npm ci --ignore-scripts && npm rebuild better-sqlite3 && npm --prefix client ci`.

## Écrire du code ici

- Toute requête marche sur SQLite **et** Postgres (paramètres `?`, dates calculées en JavaScript) et filtre par `profile_id`.
- Nouvelle route : dans `server/src/`, rien à ajouter dans `api/`. Nouvelle page : son adresse va aussi dans `vercel.json`.
- Nouvelle colonne ou table : la compléter dans `test/aide/modules.js`. Les tests signalent ce qui a été oublié.
- Un bug corrigé a son test, écrit d'abord et vu en échec.

## Où trouver quoi

Commencer par l'[index de la base de connaissance](docs/base/README.md) et n'ouvrir que les fiches utiles : [pièges](docs/base/technique/pieges.md) avant de coder, [usine](docs/base/usine.md) pour l'organisation. Une information est écrite à un seul endroit ; mettre à jour la fiche dans le même commit que le code.

Étapes guidées : `/lancer-ticket` (session PM), `/verifier` (fin de ticket), `/cloturer-ticket` (session PM, après « Publier »).
