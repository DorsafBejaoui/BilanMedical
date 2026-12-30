# L'usine : d'une idée à une modification en ligne

```
Vous : une idée ou un bug
  → Session PM : écrit un ticket dans PROJECT.md, ouvre une session de dev
    → Session de dev : code et tests sur une branche à part
      → Contrôle automatique « ci » : construction, tests app du PC, tests site
        → Vous : « Publier »
          → Site à jour, puis contrôle automatique « apres-mise-en-ligne »
```

**Vous n'intervenez qu'à deux moments :** décrire le besoin, puis dire « Publier ».

## Qui fait quoi

| Rôle | Peut modifier | Ne fait pas |
|---|---|---|
| Session PM | `docs/PROJECT.md`, `decisions.md` | Le code |
| Session de dev | Le code, les tests et la fiche concernés par **son** ticket | `PROJECT.md`, une mise en production sans accord |
| Vous | Les réglages GitHub, Vercel et Supabase ; la décision de publier | — |

Un ticket = une session = une branche. Deux sessions ne modifient jamais les mêmes fichiers en même temps. Une branche en retard intègre la production par `git merge`, jamais par un envoi forcé.

## Les outils de l'usine

| Quoi | Où | Rôle |
|---|---|---|
| Consignes | [`CLAUDE.md`](../../CLAUDE.md), `.claude/rules/` | Lues par chaque session ; les règles, seulement quand elle touche aux fichiers concernés |
| Démarrage | `.claude/hooks/session-start.sh` | Installe tout au début d'une session cloud. Ne fait rien sur un PC |
| Étapes guidées | `.claude/skills/` | `/lancer-ticket` et `/cloturer-ticket` (PM), `/verifier` (dev) |
| Tests | `test/` | `npm test` : app du PC. `npm run test:web` : site. Toujours sur une base jetable |
| Garde avant commit | `.githooks/pre-commit` | Refuse un fichier de données ou un mot de passe |
| Contrôle avant publication | [`ci.yml`](../../.github/workflows/ci.yml) | Rien n'est publié sans lui. GitHub ne l'impose qu'une fois le [verrou](gestes/proteger-production.md) posé |
| Contrôle après publication | [`apres-mise-en-ligne.yml`](../../.github/workflows/apres-mise-en-ligne.yml) | Attend Vercel, puis vérifie que le site répond et que rien ne sort sans mot de passe |

**Modèle.** Sonnet pour un ticket bien défini ; Opus pour la sécurité, le schéma de base, Vercel, ou un bug qui a résisté à deux essais. Une nouvelle session par ticket : la mémoire du projet est dans ces documents, pas dans les conversations.

## Modèle de ticket

```markdown
### Ticket #N — Titre
- Pourquoi : le besoin, en une phrase
- À faire : …
- Hors périmètre : …
- Fichiers probables : …
- Vérification : comment on saura que ça marche
- Touche : local / web / les deux ; schéma de base oui/non
- Branche : claude/ticket-N-sujet
```

Le dépôt est **public** : pour un ticket de sécurité, n'écrire que le titre. Les détails passent directement dans le message à la session de dev.

## « Terminé » veut dire

- [ ] La vérification demandée dans le ticket est prouvée (résultat de test ou capture).
- [ ] Un bug corrigé a son test.
- [ ] La vérification `ci` est verte (elle essaie **les deux** bases) et la version d'essai Vercel est construite.
- [ ] La fiche concernée est à jour, dans le même envoi.
- [ ] Après publication : `apres-mise-en-ligne` verte, aucune nouvelle erreur, et la liste de ce que vous devez essayer.

## Compte rendu de la session de dev

Il se remplit dans la pull request (la demande de publication), dont le [modèle](../../.github/pull_request_template.md) s'affiche tout seul.
