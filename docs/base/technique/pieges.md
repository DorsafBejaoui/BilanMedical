# Pièges connus

Le routage Vercel est décrit dans [ARCHITECTURE.md](../../ARCHITECTURE.md).

## Avant de tester

- `npm test` et `npm run test:web` créent leur base jetable tout seuls. Pour lancer le serveur à la main, **toujours une base jetable** : sans `DB_PATH`, le serveur écrit dans `data/bilanmedical.db`, les vraies données. Sous `cmd` : `set DB_PATH=C:\temp\essai.db`, puis fermez la fenêtre après l'essai.
- Les routes de données exigent l'en-tête `X-Profile-Id` (`curl -H "X-Profile-Id: 1" …`), sinon erreur 400.

## Deux versions de SQLite

Le `postinstall` de la racine compile `better-sqlite3` pour **Electron**, alors que `npm run dev` et les tests utilisent **Node** (sinon : erreur `NODE_MODULE_VERSION`).

- Sur un PC : `npm run install:all` installe aussi une copie pour Node dans `server/`, prioritaire (vérifié sur une installation neuve, sous Linux).
- En session cloud et dans la CI : `npm ci --ignore-scripts && npm rebuild better-sqlite3`.

## Le site tourne avec Node 26, les sessions avec Node 22

- `better-sqlite3` ne se compile pas avec Node 26 : le PC doit garder une version plus ancienne. Le site ne s'en sert pas.
- Une différence invisible en local a déjà mordu : `pdf-parse` rejetait au hasard des PDF valides (environ 1 sur 8 dans nos essais avec Node 26). Passer par `readPdfText` (`server/src/pdfText.js`). La CI rejoue donc les tests du site avec Node 26.

## Mise en ligne

- Tout ce qui entre dans `claude/epic-thompson-q8ujca` **part en production**, même de la documentation : grouper les petites mises à jour. Toujours par pull request avec `ci` verte ; GitHub ne refuse un push direct que si le [verrou](../gestes/proteger-production.md) est posé.
- Les versions d'essai (Preview) n'ont **pas de base de données** : elles prouvent que le site se construit et démarre, pas que les écrans marchent. Pour ça : `npm run test:web`.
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
- Postgres renvoie les `COUNT(*)` et les colonnes `BIGINT` en **texte** : entourer de `Number(…)`.

## Fonctionnement trompeur

- Import PDF : [date et unités à vérifier](extraction-pdf.md#à-vérifier-à-chaque-import).
- Plages personnalisées ignorées dans la vue « Rapports » ([détail](extraction-pdf.md#quelle-plage-est-utilisée-)).
- [Écrans présents mais inaccessibles](modules.md#écrans-présents-dans-le-code-mais-inaccessibles).

## Erreurs dans les anciens documents

| Document | Ce qui est écrit | Ce que montre le code |
|---|---|---|
| PROJECT.md (backlog 3) | Un graphique sur le tableau de bord | Il n'y en a pas ; la courbe des mesures est dans `Suivi.jsx`, inaccessible |
