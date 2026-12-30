# Audit de performance — Suivi Ma Santé

> **Mise à jour du 30 décembre 2026.** Les mesures ci-dessous portent sur le code d'avant la fusion des correctifs (commit `27ab4be`). La branche de production contient depuis : C1 (région `cdg1`, confirmée sur le déploiement), C2 (exclusion `@napi-rs/canvas*`), C3 (liste des bilans en 2 requêtes), C4 (appels de démarrage en parallèle), C5 (cache de `/assets/`) et C7 (une seule fonction). Les gains n'ont pas été mesurés à nouveau sur le site.

Date : 29 décembre 2026. Périmètre : performance uniquement. Rien n'a été corrigé ni modifié sur Vercel ou Supabase.

Étiquettes utilisées : **[M]** mesuré, **[E]** estimé (calcul à partir de mesures et d'hypothèses), **[S]** supposé (non vérifié).

## 1. Synthèse en langage simple

- **La lenteur du site web vient surtout de la distance.** Le programme (Vercel) tourne aux États-Unis, la base de données est à Paris. Chaque question posée à la base traverse l'Atlantique, et certaines pages en posent jusqu'à 16 à la suite.
- **Une ligne de configuration règle l'essentiel.** Placer les fonctions à Paris (`cdg1`), ce qui est possible sur le plan gratuit. Le tableau de bord passerait d'environ 1,5 s à environ 0,2 s **[E]**.
- **Chaque fonction web embarque environ 68 Mo inutiles** (le moteur de lecture des scans, pourtant désactivé sur le web). C'est aussi une ligne à corriger.
- **La base elle-même est rapide** : moins de 1,5 ms en moyenne par requête **[M]**. Il n'y a pas besoin d'index, de cache serveur ni de découpage du code.
- **L'application locale (Electron) est déjà rapide** : 1 à 2 ms par page de données **[M]**. Rien à faire de ce côté.

## 2. Méthode

- **Données** : entièrement fictives, au volume réel (2 profils, 21 bilans, 147 résultats, quelques rendez-vous, rapports, notes et médicaments).
- **Web simulé** : PostgreSQL 16 local avec TLS et mot de passe, derrière un petit relais TCP qui ajoute un délai aller-retour (0, 2 ou 80 ms). L'application tournait en mode Vercel, avec une copie du dépôt.
- **Local** : base SQLite jetable (`DB_PATH`), 21 appels par point, valeur médiane.
- **Comptage SQL** : compteur placé autour de l'adaptateur de base (`get`, `all`, `run`).
- **Production** : configuration Vercel, journal du dernier build, conseils de performance Supabase, liste des index et temps d'exécution agrégés (`pg_stat_statements`). Aucune donnée médicale lue.
- **Limites** : le site n'a pas été appelé. Les journaux d'exécution Vercel étaient vides sur la fenêtre disponible (moins d'une heure). Le relais n'imite pas le « pooler » Supabase. Les scripts de mesure ne sont pas versionnés.

Hypothèses **[S]** : aller-retour États-Unis ↔ Paris d'environ 80 ms ; Paris ↔ Paris d'environ 2 ms ; navigateur (Tunisie ou Europe) ↔ fonction d'environ 120 ms aujourd'hui et 40 ms à Paris.

## 3. Mesures

### 3.1 Par point d'accès (profil avec 14 bilans, connexion déjà ouverte)

| Point d'accès | Requêtes SQL à la suite [M] | Temps serveur, base à 80 ms [M] | Temps serveur, base à 2 ms [M] | Réponse [M] |
|---|---|---|---|---|
| `/api/health`, `/api/auth` (lecture) | 0 | 2 ms | 2 ms | < 0,1 Ko |
| `/api/profiles` | 1 | 85 ms | 5 ms | 0,6 Ko |
| `/api/blood/catalog` | 1 | 84 ms | 5 ms | 9 Ko |
| `/api/medications`, `/appointments`, `/summaries`, `/radiology`, `/profile`, `/profile/activities`, `/blood/references` | 2 | 166–167 ms | 7–9 ms | 0,3–15 Ko |
| `/api/blood/summary` | 3 | 249 ms | 13 ms | 5 Ko |
| `/api/synthesis` | 8 | 662 ms | 27 ms | 1 Ko |
| `/api/stats` (tableau de bord) | 10 | 905 ms | 36 ms | 4 Ko |
| `/api/blood/tests` | 2 + 1 par bilan = **16** | **1317 ms** | 53 ms | 13 Ko |

À retenir : **une requête SQL = un aller-retour**. Les temps à 2 ms sont légèrement surévalués par la précision des minuteries du relais.

### 3.2 Par page, site web

| Situation | Aujourd'hui [E] | Après passage à Paris [E] |
|---|---|---|
| Ouverture du site sur le tableau de bord (4 appels à la suite) | ≈ 1,5 s | ≈ 0,2 s |
| Page « Bilans sanguins » (4 appels en parallèle) | ≈ 1,4 s | ≈ 0,1 s |
| Page « Synthèse » | ≈ 0,8 s | ≈ 0,07 s |
| Page simple (médicaments, rendez-vous…) | ≈ 0,3 s | ≈ 0,05 s |
| Surcoût si la fonction doit ouvrir sa connexion à la base | + 0,7 à 0,9 s ([M] à 80 ms simulés) | + moins de 0,1 s [M] |

Le démarrage de la fonction elle-même s'ajoute à froid : quelques centaines de ms à 1 s **[S]**.

### 3.3 Démarrage, taille, build

| Élément | Valeur |
|---|---|
| Chargement de l'application au démarrage (machine d'audit) | 120 ms [M] |
| Import seul : express / resend / multer / postgres / bcryptjs / pdf-parse | 76 / 31 / 28 / 22 / 11 / 3 ms [M] (les valeurs se recouvrent, ne pas les additionner) |
| Vérification du mot de passe (bcrypt) | 81 ms, à la connexion seulement [M] |
| Contenu d'une fonction web | **≈ 80 Mo, dont 68 Mo de `@napi-rs`** ; 12 Mo sans eux [M, outil `@vercel/nft` en local, non confirmé sur Vercel] |
| Fichiers de fonctions dans `api/` | 12 [M] |
| Région des fonctions | `iad1` (États-Unis) [M] ; base en `eu-west-3` (Paris) [M] |
| Interface : JavaScript / CSS compressés | 70 Ko / 3,7 Ko (gzip) [M] |
| Dépendances installées : racine / client | 509 Mo (dont 207 Mo `app-builder-bin`, outil Electron) / 48 Mo [M] |
| Build Vercel complet | ≈ 72 s, dont ≈ 50 s après l'installation et la construction de l'interface, surtout l'emballage des fonctions [M pour les durées, E pour l'attribution] |

## 4. Constats, classés par gain attendu

### C1. Fonctions aux États-Unis, base à Paris — gain très fort

- **Preuve** : réglage du projet et dernier déploiement en `iad1` ; base en `eu-west-3` ; `vercel.json` ne précise aucune région ; requêtes en série dans `server/src/index.js:99-124` et `server/src/blood.js:279-285`.
- **Recommandation** : ajouter `"regions": ["cdg1"]` dans `vercel.json`. Le plan Hobby autorise une seule région, au choix (documentation Vercel). Autre voie : tableau de bord Vercel → *Settings* → *Functions* → *Function Region*. Dans les deux cas, redéployer.
- **Vérifier** : le déploiement doit indiquer `cdg1`. Dans les outils du navigateur, l'en-tête `x-vercel-id` d'un appel `/api/...` doit contenir `cdg1`.
- **Effort** : 5 minutes. **Risque** : très faible, réversible. Sans effet sur l'application locale.

### C2. 68 Mo inutiles dans chaque fonction — gain sur le démarrage à froid et le build

- **Preuve** : `vercel.json:8` exclut `node_modules/@napi-rs/canvas/**` (1 Mo) mais pas les paquets voisins qui contiennent le binaire : `@napi-rs/canvas-linux-x64-gnu` (35 Mo) et `-musl` (31 Mo) **[M]**.
- **Recommandation** : remplacer ce motif par `node_modules/@napi-rs/canvas*/**`.
- **Gain** : contenu d'une fonction d'environ 80 à 12 Mo **[M en local]**. L'effet en secondes sur le démarrage à froid et le build n'est pas mesuré **[S]**.
- **Effort** : 5 minutes. **Risque** : faible. L'OCR est déjà annoncé désactivé sur le web. Tester sur un déploiement de prévisualisation un import de PDF texte. L'application locale ne lit pas `vercel.json`.

### C3. `/api/blood/tests` fait une requête par bilan — gain moyen, qui grandit avec le temps

- **Preuve** : `server/src/blood.js:279-285` **[M : 16 requêtes pour 14 bilans]**.
- **Recommandation** : lire tous les résultats du profil en une seule requête (jointure avec `blood_tests`, comme dans `getSummary`), puis les répartir par bilan en JavaScript. Garder le même ordre et la même forme de réponse.
- **Gain** : de 16 à 3 requêtes. Essai SQL à 80 ms : 1486 → 330 ms **[M]**. Une fois à Paris, environ 30 ms **[E]**.
- **Effort** : 30 minutes. **Risque** : faible. Code partagé : tester en local.

### C4. Trois appels à la suite avant d'afficher la première page — gain moyen

- **Preuve** : `client/src/App.jsx:46-59` : santé, puis session, puis profils, puis la page.
- **Recommandation** : faire renvoyer par `/api/health` l'information « session valide », ce qui supprime un appel. Plus simple encore : lancer `health` et `auth` en même temps. Conserver le cas local, sans aucun login.
- **Gain** : un aller-retour navigateur, soit 40 à 120 ms par ouverture **[E]**.
- **Effort** : 1 h. **Risque** : faible à moyen, car cela touche à la connexion. Tester web et local.

### C5. Fichiers de l'interface probablement revalidés à chaque visite — gain faible

- **Preuve** : `vercel.json` ne définit aucun en-tête de cache. Le comportement par défaut de Vercel pour un fichier statique est `max-age=0, must-revalidate` **[S : en-têtes non vérifiés sur le site]**.
- **Recommandation** : pour `/assets/(.*)` uniquement, `Cache-Control: public, max-age=31536000, immutable`. Les noms de ces fichiers changent à chaque build. Ne pas l'appliquer à `index.html` ni à `/api`.
- **Effort** : 10 minutes. **Risque** : très faible.

### C6. Requêtes répétées sur le tableau de bord, la synthèse et à chaque appel — gain faible après C1

- **Preuve** : cinq comptages séparés (`server/src/index.js:113-119`) ; vérification du profil avant chaque route (`server/src/index.js:67-74`) ; `/api/blood/catalog`, donnée fixe, passe aussi par cette vérification (`server/src/blood.js:277`).
- **Recommandation** : éventuellement regrouper les cinq comptages en une seule requête (de 10 à 6 requêtes). Garder la vérification du profil.
- **Ne pas** lancer ces requêtes en parallèle avec `Promise.all` : chaque nouvelle connexion coûte cher. Pour 10 requêtes à 2 ms : 33 ms en série, 57 ms en parallèle la première fois **[M]**.
- **Gain** : environ 10 ms à Paris **[E]**. **Effort** : 30 minutes. **Risque** : faible.

### C7. Plusieurs fonctions, donc plusieurs démarrages à froid possibles — gain incertain

- **Preuve** : 12 fichiers sous `api/`, qui chargent tous la même application. La consultation en sollicite surtout deux ou trois **[E]**. Le mode *Fluid* est actif, donc une instance peut servir plusieurs appels à la fois **[M]**.
- **Recommandation** : l'idée n° 2 du backlog (une seule fonction pour tout `/api/*`) aiderait aussi la performance. À faire après C1 et C2, sur une prévisualisation.
- **Effort** : quelques heures. **Risque** : moyen, le routage ayant déjà posé problème.

### C8. Réglages du client Postgres — pas de gain de vitesse visible

- **Preuve** : `server/src/db/postgres.js:8-12` : seuls `ssl` et `prepare: false` sont définis. Valeurs par défaut : 10 connexions, 30 s de délai de connexion, pas de fermeture des connexions inactives.
- **Recommandation** : par prudence, `max: 3` à `5`, `idle_timeout: 20`, `connect_timeout: 10`. Vérifier que `DATABASE_URL` vise le pooler en mode transaction (port 6543) **[S : valeur non lue]**.
- `fetch_types: false` n'apporte qu'un gain marginal (774 → 744 ms sur une première requête à 80 ms) **[M]**.
- **Effort** : 10 minutes. **Risque** : faible. Sans effet en local.

## 5. Pistes écartées à ce volume

| Piste | Pourquoi l'écarter |
|---|---|
| Ajouter des index (Supabase signale 7 clés étrangères `profile_id` sans index) | Quelques dizaines de lignes par table ; requêtes à moins de 1,5 ms en moyenne [M]. Aucun gain perceptible. Sans danger si on veut faire taire l'avertissement. En SQLite, même conclusion. |
| Charger les pages à la demande (*lazy loading*) | 70 Ko compressés au total. |
| Réduire les rendus React, ajouter `memo` | Listes de quelques dizaines d'éléments ; aucun problème observé à la lecture du code. |
| Cache côté serveur ou bibliothèque de cache côté client | Complexité et risque d'afficher des données périmées pour un gain négligeable après C1. |
| Charger `pdf-parse` à la demande | Son import ne coûte que 3 ms [M] : il charge son moteur au premier PDF seulement. |
| Charger `resend` à la demande | Au mieux quelques dizaines de ms au démarrage à froid. Seulement si l'on touche déjà à `auth.js`. |
| Raccourcir le build en évitant les outils Electron sur Vercel | L'installation prend environ 8 s [M]. Peu d'intérêt, avec un risque pour le build de bureau. |

## 6. Les 5 actions à faire en premier

1. **Passer les fonctions à Paris** (`"regions": ["cdg1"]`), puis vérifier `x-vercel-id`. — C1
2. **Exclure tous les paquets `@napi-rs/canvas*`** des fonctions, tester sur une prévisualisation. — C2
3. **Réécrire `/api/blood/tests`** avec deux requêtes au lieu d'une par bilan, tester en local. — C3
4. **Mettre en cache `/assets/`** dans `vercel.json`. — C5
5. **Supprimer un appel au démarrage** (santé + session). — C4

Après les actions 1 et 2, mesurer à nouveau dans le navigateur (onglet *Réseau*) avant de décider des suivantes : il est probable que la lenteur ressentie aura déjà disparu.
