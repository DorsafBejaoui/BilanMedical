# Pièges connus

Le routage Vercel est décrit dans [ARCHITECTURE.md](../../ARCHITECTURE.md).

## Avant de tester

- **Toujours une base jetable.** Sans `DB_PATH`, le serveur écrit dans `data/bilanmedical.db`, les vraies données. Sous `cmd` : `set DB_PATH=C:\temp\essai.db`, puis fermez la fenêtre après l'essai.
- Les routes de données exigent l'en-tête `X-Profile-Id` (`curl -H "X-Profile-Id: 1" …`), sinon erreur 400.

## Installation neuve : le serveur local ne démarre pas

Reproduit sous Linux : après `npm run install:all`, `npm run dev` échoue avec `NODE_MODULE_VERSION`. Le `postinstall` de la racine compile `better-sqlite3` pour **Electron**, alors que `npm run dev` utilise **Node**. `cd server && npm install` crée une copie compilée pour Node, prioritaire, qui survit aux `install:all` suivants (vérifié).

## Mise en ligne

- Un push sur `claude/epic-thompson-q8ujca` **part en production**, même pour de la documentation.
- Les déploiements Preview partagent la base de production (d'après PROJECT.md).
- Variable d'environnement modifiée : il faut **redéployer**.
- Tester uniquement sur https://bilanmedical-web.vercel.app.

## Une seule fonction Vercel

- `api/index.js` reçoit **tout** `/api/*`, grâce à la première règle de `vercel.json`. **N'ajoutez pas de fichier dans `api/`** pour une nouvelle route : déclarez-la dans `server/src/`, elle marche en local et en ligne.
- Pourquoi : hors Next.js, Vercel comprend `[...path].js` comme **un seul** segment d'adresse. L'ancienne méthode demandait un fichier par route et avait atteint la limite de 12.
- `functions` et `regions` de `vercel.json` : garder `api/index.js` et `cdg1` (Paris, à côté de la base). Un aller-retour vers la base par requête SQL : évitez les requêtes dans une boucle.

## Erreurs du serveur

- `server/src/errors.js` rattrape les erreurs de toutes les routes, y compris `async`. Il s'importe **avant** les routes ; `errorHandler` reste **en dernier**.
- Pour un message destiné à l'utilisatrice : `throw badRequest('…')`. Pour un nombre facultatif : `optionalNumber(valeur, nom)`.
- Ne jamais écrire le contenu d'une requête dans les journaux : données médicales.
- Express décode déjà `req.params` : pas de `decodeURIComponent` en plus (cassait les marqueurs en « % »).
- Postgres renvoie les `COUNT(*)` en **texte** : entourer de `Number(…)`.

## Fonctionnement trompeur

- Import PDF : [date et unités à vérifier](extraction-pdf.md#à-vérifier-à-chaque-import).
- Plages personnalisées ignorées dans la vue « Rapports » ([détail](extraction-pdf.md#quelle-plage-est-utilisée-)).
- [Écrans présents mais inaccessibles](modules.md#écrans-présents-dans-le-code-mais-inaccessibles).

## Erreurs dans les anciens documents

| Document | Ce qui est écrit | Ce que montre le code |
|---|---|---|
| PROJECT.md (backlog 3) | Un graphique sur le tableau de bord | Il n'y en a pas ; la courbe des mesures est dans `Suivi.jsx`, inaccessible |
