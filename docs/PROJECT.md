# Tableau de bord projet — Suivi Ma Santé (BilanMedical)

Document vivant, à tenir à jour par la session PM et par chaque session de développement. Pour le fonctionnement technique, voir `docs/ARCHITECTURE.md`.

## Liens importants

| | |
|---|---|
| Dépôt GitHub | https://github.com/DorsafBejaoui/BilanMedical |
| Branche de production | `claude/epic-thompson-q8ujca` (toujours par pull request) |
| Application web (URL stable) | https://bilanmedical-web.vercel.app |
| Mot de passe d'accès au site | Géré depuis Mon profil → 🔒 Sécurité (plus un mot de passe fixe depuis la mise en place de l'auth — voir `docs/ARCHITECTURE.md`) |
| Projet Vercel | `bilanmedical-web` — project_id `prj_Nh807LIDr50qdfDzJXkyHnjU70dO`, team_id `team_JzKas0qCey5trlC61YpuAePP` |
| Projet Supabase | `bilanmedical-web` — project_id `akfnckydlsmslmthowzs`, région `eu-west-3` |
| Service email (reset mot de passe) | Resend — clé API en variable d'environnement Vercel `RESEND_API_KEY` |

### Variables d'environnement Vercel

Les secrets sont réservés à la **production**. Les versions d'essai (preview) reçoivent des valeurs factices pour `DATABASE_URL` et `AUTH_SECRET` : elles démarrent, mais n'ont aucune donnée.

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Connexion Postgres Supabase (pooler, port 6543) — fait basculer l'adaptateur DB côté serveur |
| `AUTH_SECRET` | Clé de signature des cookies de session (auth web) |
| `RESEND_API_KEY` | Envoi des emails de réinitialisation de mot de passe |
| `OCR_ENABLED` | `"false"` — désactive l'OCR sur le web (trop lourd pour une fonction serverless) |
| `SITE_PASSWORD` | **Obsolète**, n'est plus utilisée depuis la mise en place de l'auth applicative (ancien système Basic Auth). À nettoyer un jour, sans urgence. |

## Backlog

Statuts : 📋 À faire · 🔄 En cours · ✅ Fait

| # | Titre | Statut | Notes |
|---|---|---|---|
| 1 | Durcir l'authentification web | 📋 À faire | Priorité proposée : haute. Détails transmis à la session PM, à ne pas écrire ici (dépôt public) |
| 2 | Router tout `/api/*` vers une seule fonction Vercel | ✅ Fait | `api/index.js` |
| 3 | Vérifier les actions jamais testées | ✅ Fait par des tests | Créer, modifier, supprimer dans chaque module, import PDF et CSV : couverts par `npm run test:web`. Reste un essai par l'utilisatrice sur le site : importer un vrai PDF, enregistrer une valeur usuelle |
| 4 | Harnais : consignes, tests, contrôles automatiques, publication par pull request | ✅ Fait | [L'usine](base/usine.md) |
| 5 | Recharger une sauvegarde téléchargée | 📋 À faire | « Télécharger mes données » existe ; l'inverse n'existe pas, donc une restauration serait manuelle |
| 6 | Version d'essai avec des données inventées | 📋 À faire, si besoin | Second projet Supabase gratuit rempli de données fictives. Utile pour essayer un écran avant publication |
| 7 | Affichage : bouton « Se déconnecter » illisible, grands vides dans les formulaires | 📋 À faire | Détail ci-dessous |
| 8 | Poser le verrou GitHub sur la branche de production | 📋 À faire par l'utilisatrice | [Marche à suivre](base/gestes/proteger-production.md), 2 minutes |

### Ticket #7 — Bouton « Se déconnecter » illisible et grands vides dans les formulaires
- Pourquoi : le texte du bouton est foncé sur fond bleu foncé ; dans Mon profil, le bloc Sécurité (et toute la page sur téléphone) a de grands espaces vides entre les champs
- À faire : dans `client/src/styles.css`, `.btn.ghost` l'emporte sur `.sidebar-logout` (plus précis) ; `.form-row label { flex: 1 1 140px }` devient une **hauteur** de 140 px quand la ligne passe en colonne. Vérifier aussi qu'on peut se déconnecter sur téléphone, où le pied de la barre latérale est masqué
- Hors périmètre : refaire le style des écrans
- Vérification : captures de Mon profil avant et après, en 1280 px et en 390 px de large
- Touche : les deux ; schéma de base non
- Branche : `claude/ticket-7-affichage-formulaires`

### Idées identifiées mais non priorisées

- Protection anti-brute-force sur le login (limiter les tentatives de mot de passe) — mentionné comme amélioration possible, pas demandé explicitement
- Nettoyer la variable d'environnement `SITE_PASSWORD` (obsolète)
- Script de migration automatisé bout-en-bout fiable (`export-import.mjs` ne fonctionne pas à cause de problèmes de connectivité réseau au pooler Supabase — voir ARCHITECTURE.md)

## Journal des bugs identifiés et corrigés

### 1. 404 sur toutes les routes `/api/*` à 2+ segments (bilans sanguins, activités physiques vides)
- **Symptôme** : module "Bilans sanguins" et "Activités physiques" (profil) vides avec erreur 404, alors que les autres modules fonctionnaient
- **Cause racine** : le catch-all dynamique Vercel (`api/[...path].js`) ne se déclenche que pour une capture de tableau de longueur 1 — jamais 0, jamais 2+ (comportement de plateforme, pas de notre code)
- **Fix** : éclatement en fichiers de route explicites par groupe (voir `docs/ARCHITECTURE.md`, section pièges Vercel n°2), en respectant la limite de 12 fonctions (Hobby)
- **Effet de bord positif** : suppression de `middleware.js` (Basic Auth, devenu inutile après la mise en place de l'auth applicative) a libéré un slot de fonction, permettant de réintroduire `profiles/[id].js`

### 2. Projet Supabase se met en pause automatiquement
- **Symptôme** : erreurs de connexion DB aléatoires ("tenant not found", DNS introuvable) après une période d'inactivité
- **Cause** : plan gratuit Supabase, pause automatique après inactivité
- **Fix** : relancer le projet (`restore_project`), attend ~1-2 min pour redevenir actif

### 3. Écran de connexion qui "flashe" puis disparaît
- **Symptôme** : l'écran de login apparaissait brièvement puis laissait place au contenu, même sans ressaisir le mot de passe
- **Cause** : comportement normal (session de 30 jours déjà valide) + défaut d'affichage (état `authenticated` initialisé à `false` au lieu de `null`, causant un rendu intermédiaire incorrect pendant le chargement)
- **Fix** : état `authenticated` à trois valeurs (`null` = pas encore vérifié / `true` / `false`)

### 4. Bouton "Se déconnecter" invisible
- **Cause** : couleur de texte/bordure par défaut (`.btn.ghost`) prévue pour fond clair, illisible sur le dégradé bleu foncé de la barre latérale
- **Fix** : classe dédiée `.sidebar-logout` avec couleurs adaptées au fond sombre

### 5. Barre latérale : bouton "Se déconnecter" inaccessible (hors écran)
- **Cause** : 8 modules + sélecteur de profil + bouton + pied de page dépassaient la hauteur de l'écran, sans possibilité de défiler
- **Fix** : espacements réduits + `overflow-y: auto` en filet de sécurité sur la barre latérale

### 6. Pied de page "Données stockées localement" trompeur sur le web
- **Cause** : texte hérité de la version avant déploiement web, jamais mis à jour
- **Fix** : texte conditionnel selon `authRequired` (web → "Données hébergées en ligne (Supabase)", local → inchangé)

### 7. Panneau "Sécurité" (Mon profil) débordant de son cadre
- **Cause** : formulaires mélangeant plusieurs champs + bouton dans un `.form-row` sans retour à la ligne (`flex-wrap` absent)
- **Fix** : `flex-wrap: wrap` + largeur minimale des labels + classe `.form` ajoutée pour l'empilement label/champ cohérent avec le reste de l'app

### 8. Email de réinitialisation non reçu (premier test)
- **Cause** : aucune adresse de récupération encore enregistrée côté utilisatrice (champ vide en base) — comportement attendu du système (pas d'erreur, juste rien à envoyer)
- **Fix** : aucun, pédagogie — rappeler qu'il faut enregistrer l'email de récupération dans Mon profil → Sécurité avant de tester "mot de passe oublié"

### 9. Migration : 16 valeurs usuelles non reprises
- **Constat** : l'export local contenait 88 valeurs usuelles, 72 ont été importées dans Supabase. Les 16 manquantes étaient des doublons au nom mal encodé (ex. `Cholest�rol total`), chacun ayant une version correcte et plus récente, elle bien importée
- **Reste à faire** : rien côté web ; les doublons existent toujours dans la base locale

### 10. Import de PDF refusé au hasard sur le site
- **Constat** : trouvé par les nouveaux tests, pas signalé par l'utilisatrice. Avec la version de Node du site (26), environ 1 PDF valide sur 8 était déclaré illisible dans nos essais (PDF inventés) ; aucun avec Node 22, celle des sessions
- **Cause** : la bibliothèque `pdf-parse` se trompe selon la façon dont le fichier lui est transmis
- **Fix** : `server/src/pdfText.js` ; la CI rejoue les tests du site avec Node 26

## Organisation du travail

Rôles, modèle de ticket, définition de « terminé » et outils : [l'usine](base/usine.md). Règles absolues : [`CLAUDE.md`](../CLAUDE.md).
