# Audit d'architecture — Suivi Ma Santé

Date : 29 décembre 2026 · Version auditée : `27ab4be` · Aucun code n'a été modifié.

**Niveaux de preuve** : ✅ vérifié (test exécuté, ou configuration lue) · 🔎 déduit (lecture du code ou de la documentation) · ❓ non vérifiable ici.

Le dépôt étant public, les constats de sécurité ont été transmis séparément. La performance et les tests font l'objet de deux autres audits.

## 1. Synthèse en langage simple

L'architecture est saine et adaptée à une application familiale : un seul code, deux façons de le faire tourner (sur le PC, sur le web). **Il n'y a rien à reconstruire.** Les problèmes sont localisés, et la plupart se corrigent en quelques lignes.

1. **Sur le site web, enregistrer ou importer une « valeur usuelle » ne fonctionne pas.** Cela marche sur le PC. Un test sur une base Postgres locale reproduit la panne.
2. **Une erreur imprévue n'est pas rattrapée.** Au lieu d'un message, le serveur s'arrête (web, mode développement) ou l'écran attend sans fin (application installée).
3. **Le mystère du 404 sur Vercel est résolu.** Vercel traduit `[...path]` en « un seul segment ». Une règle de deux lignes remplace les 12 fichiers.
4. **Les données web n'ont pas de sauvegarde automatique**, et la recette pour recréer la base est incomplète dans le dépôt.
5. **Le PC et le site sont deux carnets séparés** qui s'éloignent à chaque saisie. Il faut décider lequel fait foi : c'est une décision d'usage, pas de technique.

## 2. Méthode

- Application lancée dans une copie jetable, avec SQLite puis Postgres 16 local : les 21 mêmes requêtes sur les deux bases. La production utilise Postgres 17.
- `vercel build` (CLI 69.10.0) exécuté localement sur trois variantes de routage, puis lecture des règles produites.
- Comportement d'erreur reproduit dans Electron 33.4.11.
- Production : lecture seule de la configuration Vercel, du schéma et de la liste des migrations Supabase. Aucune donnée médicale lue. L'outil de schéma affiche aussi un nombre de lignes par table.
- Non testé : le site en production, l'installeur Windows, l'OCR.

## 3. Constats par priorité

### Priorité haute

#### H1. Valeurs usuelles impossibles à enregistrer sur le web ✅

- **Preuve** : `server/src/db/postgres.js:34` (et `:51` en transaction) ajoute `RETURNING id` à chaque INSERT. Or `marker_references` n'a pas de colonne `id` (`migration/schema.sql:137-146`). Résultat : `column "id" does not exist` sur `PUT /api/blood/references/:marker` et sur l'import CSV (`server/src/blood.js:349` et `:381`). SQLite répond 200 aux mêmes requêtes.
- **Impact** : fonction en panne sur le web. La suppression fonctionne : « remettre la valeur du catalogue » efface une valeur que l'on ne peut plus ressaisir. Les valeurs migrées restent lisibles.
- **Recommandation** : remplacer `RETURNING id` par `RETURNING *` aux deux endroits. Testé : les deux routes répondent 200.
- **Effort** : 10 min · **Risque** : très faible, le pilote local n'est pas touché.

#### H2. Aucune erreur asynchrone n'est rattrapée ✅

- **Preuve** : Express 4 ignore les promesses rejetées, et aucun gestionnaire d'erreurs n'existe dans `server/src/index.js`. Le comportement dépend de l'environnement :

| Environnement | Ce qui se passe |
|---|---|
| Serveur Node (`npm run dev`) | Le processus s'arrête (code 1) ✅ |
| Application installée (Electron) | Le serveur survit, mais la requête ne reçoit jamais de réponse ✅ |
| Vercel | Fonction interrompue et erreur 500 générique probables 🔎 |

- **Fréquence** : sur 21 scénarios, 4 arrêts avec SQLite et 8 avec Postgres (dont 3 dus à H1). Une base injoignable, par exemple en pause, produit le même effet 🔎.
- **Aggravant** : une erreur de fichier trop gros ou de JSON invalide renvoie une page HTML, que l'interface affiche en « Erreur 500 » sans explication ✅.
- **Côté interface** : plusieurs suppressions n'affichent aucune erreur (par exemple `client/src/pages/RendezVous.jsx:37`, `Medicaments.jsx:89`), et `client/src/App.jsx:54` peut rester sur « Chargement… » 🔎.
- **Recommandation** : ajouter `express-async-errors` et un gestionnaire final répondant en JSON et en français, placé avant les fichiers statiques. Testé dans la copie : 21 scénarios sur 21 sans arrêt, sur les deux bases. Ajouter les `try/catch` manquants côté interface.
- **À écarter pour l'instant** : Express 5. Il gère ces erreurs nativement, mais `app.get('*')` (`index.js:292`), utilisé par l'application locale, devrait être réécrit.
- **Effort** : 1 à 2 h · **Risque** : faible ; vérifier l'application locale.

#### H3. Pas de sauvegarde, et une reprise après incident incomplète ✅

- **Preuve** :
  - Supabase ne sauvegarde automatiquement que les offres payantes et conseille aux projets gratuits d'exporter régulièrement ([documentation](https://supabase.com/docs/guides/platform/backups)).
  - Aucune sauvegarde n'est prévue côté local non plus.
  - La production compte 5 migrations. `migration/schema.sql` ne reflète que la première : la table `site_auth` et un réglage de protection des tables n'y sont pas.
  - Une base recréée à partir du dépôt ne permettrait donc pas de se connecter. La création du premier mot de passe n'est pas documentée.
- **Pause** : après environ 7 jours de faible activité, précédée d'un courriel. Les données sont conservées et la reprise en un clic reste possible pendant 1 an ([documentation](https://supabase.com/docs/guides/platform/free-project-pausing)). C'est une gêne, pas une perte. `/api/health` répond « ok » sans interroger la base (`index.js:50`) et ne détecte donc pas la pause.
- **Recommandation** :
  1. Faire un export complet tout de suite, puis chaque mois et avant tout changement de schéma, conservé **hors du dépôt**. Le plus simple pour l'utilisatrice : un bouton « Télécharger mes données » (JSON) dans Mon profil.
  2. Ajouter au dépôt les migrations manquantes, sans aucune donnée.
  3. Essayer une fois la restauration dans une base jetable. Une sauvegarde jamais relue n'en est pas une.
  4. En local, copier la base à chaque démarrage et garder les 10 dernières copies, avec la fonction de sauvegarde de `better-sqlite3`. Copier seulement le fichier `.db` peut oublier des écritures récentes, à cause du mode WAL (`sqlite.js:21`).
- **Alternative payante** : Supabase Pro supprime la pause et ajoute 7 jours de sauvegardes. Utile seulement si le site devient la référence quotidienne.
- **Effort** : 30 min pour le premier export, une demi-journée pour le reste · **Risque** : faible. L'export contient des données médicales et doit être protégé.

#### H4. Deux bases indépendantes, sans règle de priorité ✅ (constat) / décision prise : le web

Le pilote est choisi selon l'environnement (`server/src/db/index.js:10`) et rien ne relie les deux bases. Il peut même en exister **trois** : `npm run dev` utilise `data/bilanmedical.db`, alors que l'application installée utilise `%APPDATA%\Suivi Ma Santé\bilanmedical.db` (`electron/main.cjs:26`). ❓ L'usage réel sur le PC reste à confirmer.

| Option | Avantages | Inconvénients |
|---|---|---|
| **A. Le web fait foi** ; le PC garde sa base intacte et sert d'archive et d'outil OCR | Aucun développement de synchronisation ; accès familial partout | Dépend d'Internet et de Supabase ; suppose H1 à H3 réglés ; un scan lu sur le PC doit être ressaisi |
| **B. Le PC fait foi** ; le web est une copie de consultation | Données maîtrisées, OCR, hors ligne | Il faut publier la copie et bloquer la saisie web |
| **C. Transfert ponctuel** par fichier JSON, sans modifier l'existant | Rattrape les écarts ; peut servir de sauvegarde | Règles à définir pour les doublons ; pas de fusion automatique |
| **D. Synchronisation dans les deux sens** | Confort maximal | Identifiants universels, dates de modification, suppressions, conflits : **sur-ingénierie** |
| **E. Le PC utilise la base web** | Une seule base | Perd le hors-ligne : **dégrade l'application locale, à écarter** |

- **Recommandation** : A si la famille utilise réellement le site, sinon B. Dans les deux cas, arrêter dès maintenant la double saisie. Avant de trancher, comparer le nombre de lignes et la date du dernier ajout par table, sans afficher de contenu médical.
- **Attention** : les identifiants numériques des deux bases ont évolué séparément. Le même numéro peut désigner deux éléments différents ; ne jamais fusionner sur `id`.
- **Effort** : décision immédiate, C demande environ 1 jour · **Risque** : moyen pour une fusion, donc sauvegarder avant.

> **Décision de l'utilisatrice (après l'audit) : option A, le site web fait foi.**
> - Les nouvelles saisies se font sur le site. L'application locale reste intacte et sert d'archive et d'outil OCR.
> - Avant d'arrêter la saisie locale : exporter les deux bases, puis repérer ce qui n'existe que sur le PC et le reporter sur le site.
> - H1, H2 et H3 deviennent d'autant plus prioritaires, puisque le site porte désormais les données de référence.

### Priorité moyenne

#### M1. Routage Vercel : cause trouvée, 12 fichiers remplaçables par un ✅

- **Cause** : hors Next.js, le CLI Vercel transforme `api/[...path].js` en cette règle :

  ```
  ^/api/([^/]+)/?$   →   /api/[...path]?...path=$1
  ```

  `[^/]+` signifie « tout sauf une barre oblique », donc **un seul segment**. Les autres chemins atteignent la règle suivante, `^/api(/.*)?$ → 404`. L'hypothèse de départ est confirmée. Les noms de paramètres générés (`...path`, `[...rest]`) montrent que la syntaxe Next.js n'est pas interprétée. « Zéro segment » échoue aussi, pour la même raison.
- **Contrôle** : 27 chemins d'API passés dans les règles générées.

| Variante | Fonctions | Chemins en 404 |
|---|---|---|
| Actuelle | 12 | 1 (`bilans/:id`, page non accessible) |
| `[...path].js` seul | 1 | 18 |
| **Réécriture unique** | **1** | **0** |

- **Recommandation** : un seul fichier `api/index.js` contenant la réexportation actuelle, et cette règle **en premier** dans `vercel.json` :

  ```json
  { "source": "/api/(.*)", "destination": "/api" }
  ```

  La forme `(.*)` n'ajoute aucun paramètre à l'URL. Garder la section `functions`.
- **`req.url` conservé ?** 🔎 Très probable. La production repose déjà sur ce mécanisme, et l’affichage y a été confirmé (`PROJECT.md`) : `/api/blood/catalog` est redirigé vers `[[...rest]]` et Express reçoit bien le chemin d'origine. ❓ À confirmer sur une préversion, qui utilise la même base si elle partage `DATABASE_URL` : s'y limiter à la lecture, ou à un profil de test.
- **Impact** : plus de quota à surveiller ni de fichier à créer par route ; suppression du contournement `?id=` possible, mais inutile.
- **Effort** : 1 h · **Risque** : moyen (tout le web passe par là), retour arrière immédiat. Aucun effet en local.

#### M2. Enregistrer « Masse grasse (%) » ou « Eau corporelle (%) » échoue partout ✅

- **Preuve** : Express décode déjà le paramètre, puis `blood.js:350` et `:375` le décodent à nouveau. Le `%` restant provoque `URIError: URI malformed`. Reproduit en SQLite : le serveur s'arrête. Marqueurs concernés : `server/src/catalog.js:144` et `:148`.
- **Recommandation** : supprimer les deux `decodeURIComponent`. À livrer avec H1.
- **Effort** : 5 min · **Risque** : très faible.

#### M3. Les deux pilotes ne sont pas strictement équivalents ✅

| Sujet | SQLite | Postgres | Conséquence |
|---|---|---|---|
| INSERT sans colonne `id` | OK | Erreur | H1 |
| `COUNT(*)` | nombre `2` | texte `"2"` | Sans effet visible aujourd'hui, piège pour un calcul |
| Texte dans une colonne numérique | **accepté** (`"abc"` enregistré) | Refusé | Donnée incorrecte possible en local |
| `Number("12,5")` (= NaN) | Refusé si obligatoire, vide sinon | **NaN enregistré** | Valeur perdue sans message ; les champs numériques de l'interface l'évitent normalement |
| Identifiant non numérique | 404 | Erreur | Voir H2 |
| Valeur `undefined` | Acceptée (vide) | Erreur | Idem |
| Booléen dans une colonne texte | Erreur | `"true"` | Mineur |
| `created_at` par défaut | `2026-12-29 15:59:08` | `2026-12-29T15:59:08.547Z` | Le premier peut être lu comme heure locale ; tri à mélanger avec prudence |
| Transactions simultanées | La seconde échoue proprement | Les deux passent | Acceptable en usage individuel |
| Annulation (rollback), `changes` | OK | OK | Équivalent |

- **Recommandation** : convertir les entiers `int8` en nombres dans `postgres.js` (testé), et refuser les nombres invalides avec un message clair dans `insertResults` et `crud.js`. Harmoniser les dates seulement en cas de fusion.
- **Effort** : 2 h · **Risque** : faible.

#### M4. Deux schémas entretenus à la main ✅

- **Preuve** : comparaison automatique des colonnes : identiques, sauf `site_auth.reset_token_expires` et `updated_at` (texte en local, date en production). Le code s'accommode des deux. L'écart réel est entre la production et le dépôt (voir H3).
- **Recommandation** : garder les deux schémas, avec trois règles simples.
  1. Tout changement Supabase a son fichier SQL numéroté dans `migration/`.
  2. Le même commit modifie `sqlite.js`.
  3. Un petit script compare les colonnes avant publication.
- En local, faire une copie de la base avant toute migration : certaines suppriment d'anciennes tables (`sqlite.js:213`, `:270`), sans transaction englobante.
- **Sur-ingénierie** : un ORM (Prisma, Drizzle) pour 12 tables.
- **Effort** : une demi-journée · **Risque** : faible.

#### M5. Dépendances : un doublon fragile et des versions âgées ✅

- **`server/package.json` est incomplet** : `bcryptjs` et `resend` manquent. Installé seul, le serveur ne démarre pas (`Cannot find package 'bcryptjs'`).
- **Il est pourtant utile** : la procédure documentée (`install:all`) compile `better-sqlite3` pour Electron, et `npm run dev` échoue ensuite (`NODE_MODULE_VERSION 130` contre `127`). Le reproduire ne demande que cette procédure. Une copie dans `server/node_modules` masque le problème. **Ne pas supprimer ce fichier sans remplacer ce rôle.**
- **Versions divergentes** entre les deux verrous : `express` 4.22.3 / 4.22.2, `pdfjs-dist` 6.5.438 / 6.2.108.
- **`@vercel/functions`** n'est importé nulle part.
- **État** : `npm audit` signale 0 alerte pour les dépendances de production à la racine. Les alertes portent sur Electron et ses outils (18), le client (10) et le verrou de `server/` (4). `multer` 1.x et `pdf-parse` 1.x sont d'anciennes branches (2.x disponibles). Electron 33 a douze versions majeures de retard.
- **Recommandation**, dans cet ordre :
  1. Retirer `@vercel/functions`, compléter `server/package.json`, ajouter l'installation de `server` à `install:all`.
  2. Passer à `multer` 2 et appliquer les correctifs mineurs.
  3. Mettre à jour Electron et electron-builder dans un ticket séparé, avec essai de l'installeur Windows sur une **copie** de la base.
- **Effort** : 1 h, 1 h, puis 1 jour · **Risque** : faible, faible, **moyen** pour Electron.

#### M6. Limite de taille des fichiers sur Vercel 🔎

Le serveur accepte 10 Mo et 20 Mo (`blood.js:11`, `index.js:196`), mais Vercel refuse par défaut tout envoi au-delà de 4,5 Mo ([documentation](https://vercel.com/docs/errors/function_payload_too_large)). L'utilisatrice ne verrait que « Erreur 413 ». **Recommandation** : contrôler la taille dans le navigateur, sur le web seulement, avec un message renvoyant vers l'application locale. Effort : 30 min. Risque : faible. Un stockage de fichiers dédié serait de la sur-ingénierie.

### Priorité basse

- **B1. Code mort ✅** : `client/src/pages/Bilans.jsx`, `Suivi.jsx` et `components/Sparkline.jsx` (312 lignes) ne sont reliés à aucun menu. **Ne supprimer que l'interface**, après accord de l'utilisatrice. Conserver les tables, qui peuvent contenir d'anciennes données ; `measurements` alimente encore la synthèse (`index.js:165`). `api/measurements/series` ne sert pas au tableau de bord, contrairement à `ARCHITECTURE.md`.
- **B2. Duplication ✅** : lecture PDF et bascule OCR écrites deux fois (`index.js:17-30`, `:242-282` ; `blood.js:14-27`, `:429-462`), liste des champs de profil (`index.js:136`, `profiles.js:6`), calcul de l'âge, corps de `run()` dans `postgres.js`. Extraire un `pdf.js` commun lors de la prochaine modification, pas avant.
- **B3. Découpage 🔎** : `index.js` (307 lignes) mélange démarrage, profil, statistiques et radiologie. Sortir la radiologie dans son fichier suffirait. Le découpage général est bon.
- **B4. Session expirée 🔎** : une réponse 401 en cours d'usage affiche une erreur au lieu de revenir à la connexion (`client/src/api.js:24`).
- **B5. Prochain rendez-vous 🔎** : `starts_at` est en heure locale mais comparé à l'heure UTC (`index.js:106`). En France, un rendez-vous passé reste affiché 1 à 2 h de trop.
- **B6. Documentation ✅** : `README.md` cite `db.js`, disparu, et annonce une application sans version web. `ARCHITECTURE.md` décrit le 404 sans sa cause et demande `npm run dev` après `install:all` (voir M5).
- **B7. Région ✅** : les fonctions tournent à Washington (`iad1`), la base est à Paris (`eu-west-3`). Signalé à l'audit de performance.

## 4. Ce qu'il ne faut pas faire

Pas de passage à Next.js, de microservices, de TypeScript généralisé, d'ORM, de synchronisation bidirectionnelle, de comptes individuels complexes ni d'offre Vercel payante pour contourner le quota. Rien de cela ne répond à un problème constaté pour une famille de deux profils.

## 5. Les 5 actions à faire en premier

| # | Action | Constats | Effort | Effet sur l'application locale |
|---|---|---|---|---|
| 1 | Faire un export complet des **deux** bases, conservé hors du dépôt | H3 | 30 min | Aucun (lecture seule) |
| 2 | Réparer les valeurs usuelles (`RETURNING *`, double décodage) | H1, M2 | 30 min | Corrige aussi les marqueurs en `%` |
| 3 | Rattraper les erreurs et afficher un message clair | H2 | 1 à 2 h | Plus d'attente sans fin |
| 4 | Base de référence choisie : **le site web**. Reporter les saisies présentes seulement sur le PC | H4 | Environ 1 jour | Aucun (lecture seule) |
| 5 | Passer à une seule fonction Vercel, validée en préversion | M1 | 1 h | Aucun |

Juste après : ajouter au dépôt les migrations manquantes (H3). Traiter séparément les points de sécurité transmis hors dépôt.
