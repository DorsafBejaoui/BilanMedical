# 🩺 Suivi Ma Santé

Carnet de santé familial : bilans sanguins, rapports médicaux, médicaments, rendez-vous, résumés et synthèse personnalisée, avec un profil par personne.

Un seul code, deux versions :

| Version | Base de données | Accès |
|---|---|---|
| Application du PC (Electron) | SQLite, sur la machine | Sans mot de passe |
| Site web (Vercel) | Postgres (Supabase) | Mot de passe familial |

Les deux bases sont indépendantes. ⚠️ Les conseils affichés sont indicatifs et ne remplacent pas un avis médical.

## Documentation

- **[Base de connaissance](docs/base/README.md)** : par où commencer, pour l'utilisatrice comme pour les sessions Claude
- [Architecture](docs/ARCHITECTURE.md) · [Suivi du projet](docs/PROJECT.md) · [Installeur Windows](BUILD.md)

## Code

| Dossier | Contenu |
|---|---|
| `client/` | Interface React (Vite) |
| `server/` | API Express ; `src/db/` choisit SQLite ou Postgres |
| `api/` | Point d'entrée unique de l'API sur Vercel |
| `electron/` | Application de bureau |
| `migration/` | Schéma Postgres |

Pour lancer l'application : [App locale](docs/base/gestes/app-locale.md).

> Dépôt **public** : ni secret, ni donnée médicale, ni détail de faille.
