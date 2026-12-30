# Pièges connus

Les pièges Vercel détaillés sont dans [ARCHITECTURE.md](../../ARCHITECTURE.md#️-pièges-vercel-découverts-lire-avant-de-toucher-à-api).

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
- `api/` contient 12 fichiers : la limite est **atteinte**, aucun nouveau fichier possible.
- Aucun fichier `api/` ne couvre `/api/bilans/:id` : modification et suppression échoueraient en ligne (déduit ; l'écran est de toute façon inaccessible).

## Catch-all Vercel : ce qui est observé, ce qui est supposé

- **Observé** (historique Git) : `[...path].js` répond pour un segment, pas pour deux ou plus ; `[[...rest]].js` ne répondait pas pour zéro segment.
- **Cause probable, non confirmée** : hors Next.js, Vercel traite `[...path]` comme un paramètre ordinaire d'**un seul** segment. ARCHITECTURE.md le présente comme un comportement établi des « catch-all » : ne pas généraliser.

## Fonctionnement trompeur

- Import PDF : [date et unités à vérifier](extraction-pdf.md#à-vérifier-à-chaque-import).
- Plages personnalisées ignorées dans la vue « Rapports » ([détail](extraction-pdf.md#quelle-plage-est-utilisée-)).
- [Écrans présents mais inaccessibles](modules.md#écrans-présents-dans-le-code-mais-inaccessibles).
- [Schéma Postgres incomplet](donnees.md#ajouter-ou-modifier-un-champ).

## Erreurs dans les anciens documents

| Document | Ce qui est écrit | Ce que montre le code |
|---|---|---|
| ARCHITECTURE.md (structure `api/`), PROJECT.md (backlog 3) | Un graphique sur le tableau de bord | Il n'y en a pas ; la courbe des mesures est dans `Suivi.jsx`, inaccessible |
| ARCHITECTURE.md (démarrage local) | `install:all` puis `dev` suffisent | Voir « Installation neuve » ci-dessus |
| ARCHITECTURE.md (piège 2) | Explication présentée comme certaine | Cause probable seulement |
| README.md (racine) | Mono-utilisateur, sans authentification, SQLite seul, fichier `db.js` | Multi-profils, site avec mot de passe, `db/` avec deux pilotes |
