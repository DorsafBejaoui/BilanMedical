# Tableau de bord projet — Suivi Ma Santé (BilanMedical)

Document vivant, à tenir à jour par la session PM et par chaque session de développement. Pour le fonctionnement technique, voir `docs/ARCHITECTURE.md`.

## Liens importants

| | |
|---|---|
| Dépôt GitHub | https://github.com/DorsafBejaoui/BilanMedical |
| Branche de développement | `claude/epic-thompson-q8ujca` |
| Application web (URL stable) | https://bilanmedical-web.vercel.app |
| Mot de passe d'accès au site | Géré depuis Mon profil → 🔒 Sécurité (plus un mot de passe fixe depuis la mise en place de l'auth — voir `docs/ARCHITECTURE.md`) |
| Projet Vercel | `bilanmedical-web` — project_id `prj_Nh807LIDr50qdfDzJXkyHnjU70dO`, team_id `team_JzKas0qCey5trlC61YpuAePP` |
| Projet Supabase | `bilanmedical-web` — project_id `akfnckydlsmslmthowzs`, région `eu-west-3` |
| Service email (reset mot de passe) | Resend — clé API en variable d'environnement Vercel `RESEND_API_KEY` |

### Variables d'environnement Vercel (production + preview)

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
| 2 | Router tout `/api/*` vers une seule fonction Vercel | 📋 À faire | Une réécriture explicite `/api/(.*)` vers un point d'entrée unique remplacerait les 12 fichiers et lèverait la contrainte de quota. À valider sur un déploiement de preview |
| 3 | Vérifier en production les actions jamais testées | 📋 À faire | Modifier/supprimer dans chaque module, import PDF, import CSV, graphique du tableau de bord. Seul l'affichage a été confirmé |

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

## Organisation du travail : session PM vs sessions de dev

- **Session PM** (celle qui lit ce document en premier) : rôle de chef de projet technique senior. Comprend le besoin, le challenge, le découpe en tickets clairs dans ce document, et **déclenche les sessions de dev** correspondantes (outil d'orchestration `create_session`, contexte du ticket injecté directement). Peut toucher au code ponctuellement (petite correction, revue, dépannage) mais la propriété de la qualité du code et l'implémentation des tickets reviennent aux sessions de dev — idéalement une session dédiée/spécialisée par ticket ou par type de fonctionnalité, pour ne pas faire exploser son propre contexte.
- **Session de dev** : exécute un ticket précis. Lit `ARCHITECTURE.md` + le ticket, implémente, teste (régression locale + build), déploie, rapporte à la session PM. Reste concentrée sur son ticket.
- Ce document (`PROJECT.md`) est mis à jour à chaque session significative : nouveau ticket, bug trouvé/corrigé, nouveau lien ou identifiant important — par la session PM en priorité.

## Conventions de travail (rappel pour toute session, PM ou dev)

- **Le dépôt est public** : jamais de secret, de donnée médicale ni de détail de faille non corrigée dans le code, les docs ou les messages de commit
- Jamais de modification qui dégrade le comportement de l'app locale (Electron/SQLite) — toujours tester en local avant de pousser
- Toute nouvelle route `/api/*` doit respecter le piège Vercel n°2 (voir ARCHITECTURE.md) et vérifier le compte de fonctions avant ajout
- Toujours vérifier/tester sur l'URL stable `bilanmedical-web.vercel.app`, jamais une URL de déploiement figée
