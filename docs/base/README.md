# Base de connaissance — Suivi Ma Santé

Point d'entrée unique. **Ouvrez seulement la fiche dont vous avez besoin.**

## Pour vous (sans jargon)

| Je veux… | Fiche |
|---|---|
| Comprendre mon projet | [Comprendre](comprendre.md) |
| Comprendre un mot | [Glossaire](glossaire.md) |
| Savoir comment une idée devient une modification en ligne | [L'usine](usine.md) |
| Lancer ou mettre à jour l'app sur mon PC | [App locale](gestes/app-locale.md) |
| Sauvegarder ou retrouver mes données | [Sauvegarde](gestes/sauvegarde.md) |
| Le site affiche une erreur après une période sans usage | [Réveiller Supabase](gestes/supabase-en-pause.md) |
| Changer ou retrouver le mot de passe du site | [Mot de passe](gestes/mot-de-passe.md) |
| Savoir si une modification est bien en ligne | [Vérifier un déploiement](gestes/verifier-deploiement.md) |
| Annuler une modification qui pose problème | [Revenir en arrière](gestes/revenir-en-arriere.md) |
| Empêcher toute mise en ligne sans contrôle (une fois) | [Verrouiller la mise en ligne](gestes/proteger-production.md) |

## Pour les sessions Claude

Lisez d'abord [Pièges connus](technique/pieges.md) (court), puis uniquement ce qui concerne le ticket.

| Le ticket touche… | Lire |
|---|---|
| N'importe quoi : modèle de ticket, « terminé », compte rendu | [L'usine](usine.md) |
| Un écran ou un module | [Modules](technique/modules.md) |
| La base de données, un champ, une table | [Données](technique/donnees.md) |
| L'import PDF/CSV, les marqueurs, les valeurs usuelles | [Extraction et valeurs usuelles](technique/extraction-pdf.md) |
| Les conseils, dépistages, résumés automatiques | [Conseils automatiques](technique/conseils.md) |
| `api/`, Vercel, connexion au site, tests avant mise en ligne | [ARCHITECTURE.md](../ARCHITECTURE.md) |
| Liens, identifiants, variables, backlog, journal des bugs | [PROJECT.md](../PROJECT.md) |
| Un choix qu'on serait tenté de remettre en cause | [Décisions](technique/decisions.md) |

Règles non négociables : le dépôt est **public** (ni secret, ni donnée médicale ou personnelle, ni détail de faille) ; l'app locale et les données locales ne doivent **jamais** être dégradées.

## Tenir la base à jour

| Qui | Quand | Quoi |
|---|---|---|
| Session de dev | Dans le même commit que le code | La fiche qui décrit ce qui a changé ; `pieges.md` si un piège est découvert ou corrigé |
| Session PM | À la clôture d'un ticket | Vérifie que la fiche a suivi ; tient `PROJECT.md` |
| Session PM | Quand vous tranchez une question | `decisions.md` |
| Vous | Quand une fiche est fausse ou obscure | Dites-le à Claude, sans corriger vous-même |

Chaque information est écrite à **un seul** endroit ; ailleurs, on met un lien.

**Fiabilité.** Fiches vérifiées dans le code le 29/12/2026 (version `27ab4be`), et mises à jour le 30/12/2026 avec les corrections issues des audits. La mention « non vérifié » ou « déduit » signale ce qui n'a pas été contrôlé. Si le code contredit une fiche, le code a raison : corrigez la fiche.
