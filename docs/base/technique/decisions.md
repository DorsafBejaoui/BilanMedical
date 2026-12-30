# Décisions

À ne pas remettre en cause sans l'accord de l'utilisatrice.

| Décision | Raison | Origine |
|---|---|---|
| L'app locale et les données locales sont intouchables | Elle les utilise ; aucune régression acceptée | Utilisatrice |
| Un seul compte familial pour le site | Un mot de passe partagé ; les personnes sont distinguées par les profils | Utilisatrice |
| Pas d'OCR sur le web | Trop lourd pour une fonction Vercel | Utilisatrice ; raison technique dans le code |
| Backlog suivi avec Claude dans `PROJECT.md`, pas dans les issues GitHub | — | Utilisatrice |
| **Le site fait foi** : les nouvelles saisies se font en ligne ; le PC garde sa base intacte (archive, OCR) | Deux carnets s'éloignent à chaque saisie | Utilisatrice (audit d'architecture) |
| Bases locale et web séparées, sans synchronisation ; copie unique en décembre 2026 | — | Constat |
| Une seule fonction Vercel (`api/index.js`) | Plus de quota ni de fichier par route | Audits, vérifié sur une version d'essai |
| Mise en ligne par pull request, avec contrôle automatique obligatoire | Un push partait en ligne sans aucun contrôle | Audit du harness, demandé par l'utilisatrice |
| Versions d'essai sans base de données | Elles partageaient les vraies données | Audit du harness |
| Node 26 gardé sur le site, et testé dans la CI | Changer de version aurait modifié la production sans bénéfice | Audit du harness |
| Ni linter, ni TypeScript, ni tests de navigateur automatiques | Coût d'entretien supérieur au gain pour un projet de cette taille | [Audit du harness](../../audits/harness.md) |
| Un seul code pour les deux versions, avec un adaptateur SQLite / Postgres | Éviter deux applications à maintenir | Code (`server/src/db/index.js`) |
| Actions de connexion regroupées sur `/api/auth` | Ancienne limite de 12 fonctions Vercel (disparue) | Code (`auth.js`), ARCHITECTURE |
| Conseils par règles écrites à la main, sans IA | Fiables et explicables | Commentaires du code |
| Base de connaissance en Markdown, sans moteur de recherche | Projet petit ; simplicité | Utilisatrice |

Elle utilise l'app locale en **mode développement** (`npm run dev`, base `data\bilanmedical.db`), pas l'application installée. Son PC est sous Windows et elle utilise `cmd.exe` : donnez-lui les commandes dans cette syntaxe (`set VAR=valeur`, `del`), pas en PowerShell.
