# Audit du « harness » — Suivi Ma Santé

Le *harness*, c'est tout ce qui encadre le travail des sessions Claude et vérifie la qualité : consignes, réglages, tests, contrôles automatiques, mise en ligne, relais entre sessions.

> **Mis en œuvre le 30/12/2026.** Le texte ci-dessous est l'audit d'origine, gardé pour mémoire : ses exemples de code ne sont plus à copier. L'état actuel est décrit dans [l'usine](../base/usine.md).
>
> | Constats | Ce qui a été fait |
> |---|---|
> | C1, C9, C10 | `CLAUDE.md`, règles, hook de démarrage, garde avant commit, trois skills. `npm run install:all` répare aussi l'installation sur un PC |
> | C2, C13 | Publication par pull request avec vérification `ci`. **Reste à faire** : le verrou GitHub, réservé à la propriétaire du dépôt ([marche à suivre](../base/gestes/proteger-production.md)) |
> | C3, C5 | Tests dans `test/`, joués sur SQLite et sur Postgres. Onze anciens bugs réintroduits exprès : tous détectés |
> | C4 | Secrets Vercel réservés à la production, valeurs factices pour les versions d'essai |
> | C6 | `migration/schema.sql` complété ; un test compare les deux bases |
> | C7 | Inutile finalement : le Postgres de test accepte le SSL, le pilote n'a pas changé |
> | C8 | Remplacé par un contrôle lancé chez GitHub après chaque publication : aucun réglage à changer |
> | C11 | Choix inverse : Node 26 reste sur le site, et la CI le teste. Cela a révélé un bug d'import de PDF |
> | C12 | Consigne : grouper la documentation |

Périmètre : commit `27ab4be`. Au moment de l'audit, rien n'avait été installé ni modifié. L'architecture et la performance sont traitées par deux autres audits.

Légende : ✅ **vérifié** (essayé ou lu à la source) · 🧪 **proposé, non testé**.

## 1. Synthèse en langage simple

Aujourd'hui, **rien n'arrête une erreur avant qu'elle soit en ligne**. Une modification poussée sur la branche principale part directement sur le site de la famille, et les seuls contrôles sont ceux que la session pense à faire.

Trois choses sont plus urgentes que le reste :

1. **La procédure de test locale écrite dans la documentation ne marche pas sur une installation neuve.** Après `npm run install:all`, le serveur ne démarre pas sous Node.
2. **Le site en ligne et l'application locale ne se comportent pas pareil**, et personne ne le voit : la base en ligne n'est jamais testée.
3. **Il n'y a pas de filet** : ni tests, ni contrôle automatique, ni protection de la branche de production.

La solution reste petite : une page de consignes (`CLAUDE.md`), un script qui prépare chaque session, une dizaine de tests, un contrôle automatique gratuit sur GitHub, et une règle « la production ne reçoit que ce qui a passé les contrôles ».

## 2. Constats, par priorité

| # | Priorité | Constat | Recommandation | Effort | Risque de la recommandation |
|---|---|---|---|---|---|
| C1 | 🔴 | ✅ Installation neuve (essayée dans cette session) : `postinstall` recompile `better-sqlite3` pour Electron (version de module 130), Node 22 attend 127. `node server/src/index.js` échoue avec `ERR_DLOPEN_FAILED` | En session cloud : `npm ci --ignore-scripts` puis `npm rebuild better-sqlite3` (script 4.2) | XS | Faible. Ne jamais lancer ce script sur le PC (il casserait la version Electron) : il s'arrête de lui-même hors cloud |
| C2 | 🔴 | ✅ Branche de production = branche par défaut, non protégée, sans règle ni GitHub Actions | Une branche par ticket, pull request, contrôles obligatoires (section 6) | S | La fusion demande une étape de plus |
| C3 | 🔴 | ✅ Aucun test automatisé. Les vérifications décrites dans les commits sont faites à la main puis perdues | Tests avec `node:test`, intégré à Node (section 5) | M | Faible |
| C4 | 🔴 | D'après `docs/PROJECT.md`, les previews partagent les variables de la production, donc **la base réelle**. Le ticket #2 demande justement de valider sur une preview | Séparer les variables *avant* le ticket #2 (section 6.3) | S | Une preview mal configurée ne fonctionne pas, ce qui est préférable à l'écriture dans la vraie base |
| C5 | 🟠 | ✅ Écart SQLite / Postgres : les compteurs du tableau de bord sont des nombres en local et du **texte** (`"1"`) avec Postgres | Lancer les mêmes tests sur les deux bases, puis corriger avec `Number(...)` | XS | Faible |
| C6 | 🟠 | ✅ `migration/schema.sql` est incomplet : la table `site_auth` manque, et les réglages de sécurité des tables (RLS) cités dans l'historique n'y figurent pas. Une base recréée depuis ce fichier ne serait ni fonctionnelle ni équivalente à la production | Compléter le fichier et noter que toute évolution du schéma passe par lui | S | Comparer avec la production (structure seule, jamais les données) |
| C7 | 🟠 | ✅ Le pilote Postgres impose SSL : impossible de le tester sur une base jetable sans SSL | Une ligne dans `server/src/db/postgres.js` : `ssl: process.env.PGSSL_DISABLE ? false : 'require',` | XS | Ne jamais définir cette variable sur Vercel |
| C8 | 🟠 | ✅ Depuis cette session, le réseau refuse `bilanmedical-web.vercel.app` : la consigne « vérifier sur l'URL stable » n'est pas applicable telle quelle avec `curl` | Ajouter cet hôte aux hôtes autorisés de l'environnement cloud (action de l'utilisatrice) | XS | Faible : site protégé par connexion |
| C9 | 🟠 | ✅ Aucun `CLAUDE.md` : les règles vivent dans `docs/` et ne sont lues que si la session y pense | `CLAUDE.md` court (4.1) | XS | Une consigne n'est pas une garantie : les contrôles automatiques restent nécessaires |
| C10 | 🟠 | ✅ Dépôt public, et seul `.gitignore` protège contre un ajout de données (il a fallu le compléter après coup pour l'export) | Contrôle avant commit (4.3) | XS | Un contrôle par nom de fichier ne voit pas une donnée collée dans un texte |
| C11 | 🟡 | ✅ Vercel construit avec Node `26.x`, les sessions utilisent Node 22, et aucune version n'est fixée dans le dépôt | Ajouter `"engines": { "node": "22.x" }` à `package.json`, à valider sur une preview | XS | 🧪 Change la version d'exécution en ligne |
| C12 | 🟡 | ✅ Chaque commit de documentation déclenche un déploiement de production (les quatre derniers commits `docs:` observés) | Grouper les mises à jour de documentation. Cela compte pour le retour arrière (6.4) | — | — |
| C13 | 🟡 | ✅ `api/` contient exactement **12** fichiers, soit la limite du plan gratuit | Vérification du compte dans le contrôle automatique. Le ticket #2 supprime le problème | XS | — |

## 3. Contexte Claude : quoi charger, et quand

| Quand | Contenu | Pourquoi |
|---|---|---|
| À chaque session | `CLAUDE.md` (moins de 60 lignes) | Règles qui ne doivent jamais être oubliées |
| Session de dev, au début du ticket | `docs/ARCHITECTURE.md` + le ticket | Environ 13 000 caractères : peu coûteux |
| Session PM | `docs/PROJECT.md` | Backlog et journal |
| Seulement au besoin | `README.md`, `BUILD.md`, `docs/audits/` | Rarement utiles |

Deux points vérifiés dans la [documentation sur la mémoire](https://code.claude.com/docs/en/memory.md) :

- un import `@fichier` dans `CLAUDE.md` est chargé au lancement : il **n'économise rien**. La proposition cite donc les chemins sans `@` ;
- un fichier `.claude/rules/*.md` avec un champ `paths` n'est chargé que lorsque Claude travaille sur les fichiers concernés : utile pour les pièges Vercel.

`README.md` est périmé (il décrit une application sans authentification et un fichier `server/src/db.js` qui n'existe plus). À corriger à l'occasion d'un ticket.

Quand le journal des bugs de `PROJECT.md` dépassera environ 200 lignes, déplacer les anciennes entrées dans `docs/journal.md`.

## 4. Propositions prêtes à copier

### 4.1 `CLAUDE.md` (à la racine) 🧪

```markdown
# Suivi Ma Santé

Application médicale familiale. Un seul code pour deux usages : app de bureau
(Electron + SQLite) et site web (Vercel + Supabase Postgres).
L'utilisatrice n'est pas développeuse (elle débute en Python ; ici c'est du
JavaScript) : répondre en français, simplement, sans jargon non expliqué.

## Règles absolues
- Le dépôt est PUBLIC : aucun secret, aucune donnée médicale, aucun détail de
  faille non corrigée (code, docs, commits, pull requests, tickets).
- Ne jamais lire les données de santé réelles (Supabase, data/, exports).
  Pour tester : données inventées et base jetable.
- Ne jamais dégrader l'app locale.
- La branche claude/epic-thompson-q8ujca est la PRODUCTION : ne jamais y
  pousser du code. Une branche par ticket, puis pull request.
- Ne rien changer sur Vercel, Supabase ou GitHub (réglages) sans accord.

## Commandes
- Tests : `npm test`
- Build web : `npm run build:client`
- Serveur seul : `DB_PATH=/tmp/test.db node server/src/index.js`

## Pièges
- `api/` : 12 fichiers maximum, et les captures dynamiques Vercel ne prennent
  qu'un segment. Lire docs/ARCHITECTURE.md avant de toucher à api/ ou vercel.json.
- Toute requête SQL doit marcher sur SQLite ET Postgres.
- Toute nouvelle colonne : server/src/db/sqlite.js, migration/schema.sql, et la
  liste des champs autorisés de la route.
- Toute donnée personnelle est filtrée par profile_id.

## Documents
- docs/ARCHITECTURE.md : à lire avant de développer.
- docs/PROJECT.md : backlog et journal ; seule la session PM le modifie.

## Terminé
Tests et build verts, preuve dans le compte rendu, rien d'autre que le ticket.
```

La ligne `npm test` suppose que les tests de la section 5 existent ; la ligne sur la pull request suppose la section 6.

Optionnel, `.claude/rules/vercel.md` 🧪 :

```markdown
---
paths:
  - "api/**"
  - "vercel.json"
---
Relire « Pièges Vercel » dans docs/ARCHITECTURE.md avant de modifier.
```

### 4.2 `.claude/settings.json` et script de démarrage

```json
{
  "permissions": {
    "deny": [
      "Read(data/**)",
      "Read(migration/export*.json)",
      "Read(.env)",
      "Read(.env.*)",
      "Bash(git push --force *)",
      "Bash(git push -f *)"
    ]
  },
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|resume",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/session-start.sh",
            "timeout": 300
          }
        ]
      }
    ]
  }
}
```

- ✅ D'après la [documentation des environnements cloud](https://code.claude.com/docs/en/cloud-environments.md), les hooks `SessionStart` du dépôt s'exécutent aussi en session cloud.
- 🧪 La documentation lue ne dit pas si les règles `permissions` d'un projet s'appliquent en session cloud.
- ✅ D'après la [documentation des permissions](https://code.claude.com/docs/en/permissions.md), ces règles **ne sont pas une barrière de sécurité** : un script, ou une commande écrite autrement, les contourne. La vraie protection de la production est côté GitHub (6.1).

`.claude/hooks/session-start.sh` (à rendre exécutable avec `chmod +x`) :

```bash
#!/bin/bash
# Prépare une session cloud pour les tests. Ne fait RIEN sur un PC.
set -euo pipefail
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR"
{
  # --ignore-scripts : évite la recompilation de better-sqlite3 pour Electron
  npm ci --ignore-scripts
  npm rebuild better-sqlite3
  npm --prefix client ci
  git config core.hooksPath .githooks
} >&2
```

✅ Essayé sur une copie (sans la ligne `git config`) : environ 7 secondes avec le cache npm présent, SQLite fonctionne, le serveur démarre, le build passe ; hors cloud le script ne fait rien. 🧪 Son déclenchement par Claude Code lui-même n'a pas été essayé.

### 4.3 Contrôle avant commit : `.githooks/pre-commit`

```sh
#!/bin/sh
# Refuse de commiter des fichiers pouvant contenir des données médicales ou des secrets.
bad=$(git diff --cached --name-only --diff-filter=ACMR | grep -E -i '(^|/)\.env($|\.)|\.(db|db-wal|db-shm|sqlite|pdf|csv)$|(^|/)export[^/]*\.json$')
if [ -n "$bad" ]; then
  echo "Commit refusé (dépôt public). Fichiers interdits :" >&2
  echo "$bad" >&2
  exit 1
fi
```

✅ Essayé : un commit normal passe, `.env` et `migration/export.json` sont refusés, aucun fichier actuel du dépôt n'est concerné. Rendre exécutable. C'est un hook Git ordinaire : il agit quelle que soit la façon dont la commande est écrite, mais se contourne avec `--no-verify`. En complément, vérifier dans les réglages GitHub que la détection de secrets et la « push protection » sont actives (🧪 non consulté).

### 4.4 Skill de vérification : `.claude/skills/verifier/SKILL.md` 🧪

```markdown
---
name: verifier
description: Vérifications avant de proposer une mise en production. À utiliser à la fin d'un ticket.
---
1. `npm test` et `npm run build:client` : coller le résultat.
2. `find api -name "*.js" | wc -l` : 12 maximum.
3. Si l'écran a changé : capture Playwright avec des données inventées, en
   largeur bureau et en petite hauteur (barre latérale).
4. Si du texte affiché a changé : est-il vrai en local ET sur le web ?
5. `git diff` complet : aucun secret, aucune donnée, rien hors du ticket.
6. Lancer /code-review ; /security-review si auth, profils ou import de fichiers.
7. Rédiger le compte rendu (modèle dans docs/PROJECT.md).
```

`/code-review` et `/security-review` sont des [commandes intégrées](https://code.claude.com/docs/en/commands.md) : inutile de créer des sous-agents de revue.

## 5. Stratégie de tests

**Outil : `node:test`** (déjà dans Node, aucune dépendance). Dans `package.json` : `"test": "node --test"`.

✅ Essayé sur une copie temporaire avec Node 22 : cloisonnement entre profils, bilan sanguin (transaction, résumé, statistiques) et authentification web passent sur SQLite en moins d'une seconde. Les deux premiers passent aussi sur un vrai Postgres 16 avec les corrections C5 et C7 ; sans C5 le test du bilan sanguin échoue, et sans C7 aucun ne tourne sur une base sans SSL.

| Ordre | Test | Protège | Effort | État |
|---|---|---|---|---|
| 1 | API sur base jetable : profil B ne peut ni lire, ni modifier, ni supprimer les données de A | Cloisonnement, chaque module | ½ journée | ✅ pour les rendez-vous ; à étendre |
| 2 | Aller-retour créer / relire / modifier / supprimer par module (dont texte PDF long) | App locale, ticket #3, bugs déjà vécus | ½ journée | 🧪 |
| 3 | Mêmes tests avec `DATABASE_URL` vers un Postgres jetable | Écarts entre les deux bases | 1 à 2 h | ✅ |
| 4 | Authentification en mode web simulé (`VERCEL=1`) : sans session, mauvais mot de passe, cookie altéré, réinitialisation | À écrire **avant** le ticket #1 | 2 à 3 h | ✅ hors réinitialisation |
| 5 | Extraction des marqueurs sur des textes **inventés** imitant des mises en page de laboratoires | Import PDF | 2 à 3 h | ✅ un cas, en exportant `extractFromText` (une ligne dans `blood.js`) |
| 6 | Après déploiement : appeler chaque chemin d'API **sans connexion** et attendre `401` (la fonction répond) et non `404` (Vercel ne la trouve pas) | Routage Vercel | 1 h | 🧪 bloqué ici par C8 |

Le test 6 ne lit aucune donnée. Il faut le faire sur Vercel : un test local ne reproduit pas le routage de Vercel.

**Exemple (test 1)**, `test/api.test.js` :

```js
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 3999, base = `http://localhost:${PORT}/api`;
const dir = mkdtempSync(join(tmpdir(), 'bms-'));
let srv;

before(async () => {
  srv = spawn('node', ['server/src/index.js'], {
    env: { ...process.env, PORT: String(PORT), DB_PATH: join(dir, 't.db') }, stdio: 'inherit',
  });
  for (let i = 0; i < 50; i++) {
    try { await fetch(`${base}/health`); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('serveur non démarré');
});
after(() => { srv.kill(); rmSync(dir, { recursive: true, force: true }); });

const call = async (method, path, profile, body) => {
  const r = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(profile && { 'X-Profile-Id': String(profile) }) },
    body: body && JSON.stringify(body),
  });
  return { status: r.status, body: r.status === 204 ? null : await r.json() };
};

test('cloisonnement entre profils', async () => {
  const a = (await call('POST', '/profiles', null, { name: 'Test A' })).body.id;
  const b = (await call('POST', '/profiles', null, { name: 'Test B' })).body.id;
  const rdv = (await call('POST', '/appointments', a, { title: 'fictif', starts_at: '2099-01-01T10:00' })).body.id;
  assert.equal((await call('GET', `/appointments/${rdv}`, b)).status, 404);
  assert.equal((await call('PUT', `/appointments/${rdv}`, b, { title: 'x' })).status, 404);
  assert.equal((await call('DELETE', `/appointments/${rdv}`, b)).status, 404);
  assert.equal((await call('GET', '/appointments', b)).body.length, 0);
});
```

Les tests Postgres ne doivent **jamais** recevoir l'adresse de la base réelle : ils créent des données.

## 6. CI et déploiement

### 6.1 Séparer travail et production

1. **Maintenant, sans rien changer aux réglages Vercel** : la branche actuelle reste la production ; chaque ticket travaille sur `claude/ticket-<n>-<sujet>` puis ouvre une pull request.
2. **Puis, action de l'utilisatrice sur GitHub** (*Settings → Rules → Rulesets*, gratuit sur un dépôt public) 🧪 : sur la branche de production, exiger une pull request et le contrôle `ci`, interdire la suppression et le push forcé, sans exception pour les administrateurs.

Sans l'étape 2, la règle n'est qu'une consigne : la [documentation cloud](https://code.claude.com/docs/en/claude-code-on-the-web.md) précise que le proxy Git ne limite pas les branches qu'une session peut mettre à jour.

Renommer la branche de production en `main` est possible plus tard (réglage GitHub et Vercel). Ce n'est pas nécessaire.

### 6.2 `.github/workflows/ci.yml` 🧪

GitHub Actions est gratuit pour un dépôt public avec les machines standard. Les commandes ont été essayées une par une ici (sauf sur GitHub lui-même). Nécessite la ligne de C7, la correction C5 et les fichiers de test.

```yaml
name: ci
on:
  pull_request:
  push:
    branches: [claude/epic-thompson-q8ujca]
permissions:
  contents: read
jobs:
  ci:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env: { POSTGRES_PASSWORD: test }
        ports: ['5432:5432']
        options: >-
          --health-cmd pg_isready --health-interval 5s --health-retries 10
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci --ignore-scripts
      - run: npm rebuild better-sqlite3
      - run: npm --prefix client ci
      - run: test "$(find api -name '*.js' | wc -l)" -le 12
      - run: npm run build:client
      - run: npm test
      - run: psql -h localhost -U postgres -v ON_ERROR_STOP=1 -f migration/schema.sql
        env: { PGPASSWORD: test }
      - run: npm test
        env:
          DATABASE_URL: postgres://postgres:test@localhost:5432/postgres
          PGSSL_DISABLE: '1'
```

Aucun secret n'est nécessaire. Ne jamais en ajouter un qui donne accès à la production.

### 6.3 Previews sans base de production

Action de l'utilisatrice dans Vercel (*Settings → Environment Variables*) ; Vercel permet des [valeurs distinctes par environnement](https://vercel.com/docs/environment-variables/manage-across-environments).

1. **Tout de suite** : limiter `DATABASE_URL`, `AUTH_SECRET` et `RESEND_API_KEY` à *Production*. Les previews vérifient alors la construction et le routage ; les écrans avec données ne fonctionnent pas.
2. **Quand il faut tester avec des données** (ticket #2) : un second projet Supabase gratuit rempli de données inventées, et ses variables pour *Preview* uniquement. Supabase autorise [deux projets gratuits actifs](https://supabase.com/docs/guides/platform/billing-faq). Corriger C6 d'abord, et activer la RLS sur ce projet.

✅ Les previews sont protégées par la connexion Vercel (réglage lu sur le projet) : elles ne sont pas publiques.

### 6.4 Retour arrière

- **Site** : dans Vercel, *Instant Rollback*. Sur le plan gratuit, on ne peut revenir qu'au [déploiement de production **immédiatement précédent**](https://vercel.com/docs/deployments/rollback-production-deployment). Après une série de petits push, il peut contenir le même bug. Après un retour arrière, les nouveaux push ne sont plus mis en ligne automatiquement tant qu'on n'a pas « promu » un déploiement.
- **Méthode fiable** : `git revert` de la pull request fautive, qui redéploie une version saine.
- **Données** : le retour arrière ne restaure **pas** la base, et les sauvegardes automatiques sont réservées aux [offres payantes de Supabase](https://supabase.com/docs/guides/platform/billing-faq). C'est le risque le plus sérieux hors code : prévoir un ticket « export régulier des données du site, conservé hors du dépôt », et ne jamais changer le schéma sans sauvegarde.

## 7. Relais entre sessions

### 7.1 Modèle de ticket (dans `docs/PROJECT.md`)

```markdown
### Ticket #N — Titre
- Pourquoi : le besoin, en une phrase
- À faire : …
- Hors périmètre : …
- Fichiers probables : …
- Vérification : comment on saura que ça marche (test, capture, action à essayer)
- Touche : local / web / les deux ; schéma de base oui/non
- Modèle : sonnet (défaut) ou opus
- Branche : claude/ticket-N-sujet
```

Dépôt public : pour un ticket de sécurité, ne mettre ici que le titre ; les détails passent directement dans le message à la session de dev.

### 7.2 Définition de « terminé »

- Le critère de vérification du ticket est prouvé (sortie de test, capture).
- Un bug corrigé a son test.
- Contrôle automatique vert sur la pull request.
- Documentation mise à jour si le fonctionnement change.
- Après fusion : déploiement `READY`, pas de nouvelle erreur dans les journaux Vercel, et ce que l'utilisatrice doit essayer est écrit.

### 7.3 Compte rendu de la session de dev

```markdown
Ticket #N — terminé / partiel / bloqué
- Changé : (2 ou 3 phrases simples)
- Vérifié : (commandes et résultats)
- Non vérifié : …
- À faire par l'utilisatrice : …
- Retour arrière : git revert de la PR n° …
- Découvert en passant : … (sans détail sensible dans le dépôt)
```

### 7.4 Plusieurs sessions

- Un ticket = une session = une branche. Jamais deux sessions sur la même branche.
- Seule la session PM modifie `docs/PROJECT.md` : cela évite la plupart des conflits.
- Pas deux tickets en parallèle sur les mêmes fichiers (`index.js`, `styles.css`, schéma, `package-lock.json`).
- Une branche en retard intègre la production par `git merge`, relance les tests, jamais de push forcé.
- La PM fusionne les pull requests une par une.

### 7.5 Modèle, coût et contexte

- **Sonnet** par défaut pour un ticket bien défini. **Opus** pour la sécurité, le schéma de base, le routage ou un bug inexpliqué après deux essais. Un petit modèle pour de la recherche simple. Demander un niveau d'effort élevé seulement pour ces cas difficiles.
- Une **nouvelle session** par ticket ; une nouvelle session PM par lot de tickets. La mémoire est dans `PROJECT.md`, pas dans la conversation : c'est la réponse aux 680 000 tokens de la session précédente.
- Avant de fermer une session, noter les décisions dans le ticket ou `PROJECT.md`.
- Déléguer les explorations volumineuses à des sous-agents ; filtrer les réponses des connecteurs (limiter le nombre de résultats).
- `/compact` avec une consigne pour continuer le même sujet, `/clear` pour en changer ([gestion des coûts](https://code.claude.com/docs/en/costs.md)).

## 8. Rétrospective : ce qui aurait évité les erreurs passées

| Erreur (historique / journal) | Garde-fou qui l'aurait évitée ou raccourcie |
|---|---|
| 404 sur les API : six commits de tâtonnements le 23/12, dont un fichier de diagnostic poussé en production | Preview + test de routage sans connexion (test 6) |
| 31 fonctions au lieu de 12 (`de013c4`) | Compte des fichiers `api/` dans le contrôle automatique |
| Route `profiles/:id` retirée pour tenir le quota, puis restaurée | Idem, et ticket #2 |
| Premier déploiement en échec sur `better-sqlite3` (`5df17c6`) | Preview avant production |
| Apostrophe qui cassait le build (`04135aa`), déclaration en double (`dd4cb86`) | Build et démarrage dans le contrôle automatique |
| Marqueurs non détectés à l'import PDF (`f57edc5`) | Test d'extraction |
| Texte PDF jamais enregistré (`a745165`), rapport long refusé (`6d626f6`) | Test aller-retour créer / relire |
| Bouton invisible ou hors écran, panneau qui déborde (journal 4, 5, 7) | Capture d'écran dans la skill de vérification |
| « Données stockées localement » affiché sur le web (journal 6) | Question « vrai en local ET sur le web ? » |
| Export de données pas encore ignoré par Git (`27ab4be`) | Contrôle avant commit |

Une partie de ces erreurs aurait été vue par des outils très simples : construire, démarrer, relire ce qu'on vient d'écrire.

## 9. Écarté volontairement (excessif ici)

- **Linter et formatage** : intérêt réel mais secondaire. Un essai d'ESLint limité au serveur n'a rien remonté. À reconsidérer après les tests (les règles React Hooks seraient les plus utiles).
- **Tests de navigateur automatisés complets, objectif de couverture** : chers à entretenir.
- **TypeScript** : réécriture sans rapport avec le besoin.
- **Sous-agents personnalisés** : les commandes intégrées suffisent.
- **Hook `Stop` qui relance les tests à chaque réponse** : lent, et le contrôle automatique fait le travail.
- **Hook qui bloque `git push` vers la production** : contournable ; la règle GitHub est plus fiable.
- **Environnement de recette permanent, hébergement payant, GitHub Issues** : contraires à l'organisation choisie ou disproportionnés.

## 10. Les 5 actions à faire en premier

| # | Action | Qui | Effort |
|---|---|---|---|
| 1 | Ajouter `CLAUDE.md`, le script de démarrage, `.claude/settings.json` et le contrôle avant commit (adapter les lignes sur `npm test` et les pull requests tant que 3 et 4 ne sont pas faits) | Session de dev | 1 h |
| 2 | Vercel : réserver les variables sensibles à *Production* | Utilisatrice | 10 min |
| 3 | Tests 1, 3 et 4, avec les corrections C5, C7 et le complément de `schema.sql` (C6) | Session de dev | 1 journée |
| 4 | Ajouter la CI, puis activer la règle de protection sur la branche de production | Dev, puis utilisatrice | 1 h |
| 5 | Adopter le modèle de ticket, « une branche par ticket » et le compte rendu | Session PM | 30 min |

Dès le ticket suivant : autoriser l'URL du site dans l'environnement cloud (C8) et décider d'une sauvegarde des données (6.4).
