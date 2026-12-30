# L'usine : d'une idée à une modification en ligne

```
Vous : une idée ou un bug
  → Session PM : écrit un ticket dans PROJECT.md, ouvre une session de dev
    → Session de dev : code et tests sur une branche à part
      → Contrôles : tests, construction, version d'essai Vercel
        → Vous : « Publier »
          → Site à jour, vérifié par la session
```

**Vous n'intervenez qu'à deux moments :** décrire le besoin, puis dire « Publier ».

## Qui fait quoi

| Rôle | Peut modifier | Ne fait pas |
|---|---|---|
| Session PM | `docs/PROJECT.md`, `decisions.md` | Le code |
| Session de dev | Le code, les tests et la fiche concernés par **son** ticket | `PROJECT.md`, une mise en production sans accord |
| Vous | Les réglages GitHub, Vercel et Supabase ; la décision de publier | — |

Un ticket = une session = une branche. Deux sessions ne modifient jamais les mêmes fichiers en même temps.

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
- [ ] Le changement marche avec **les deux** bases, SQLite et Postgres, s'il touche au serveur.
- [ ] Un bug corrigé a son test.
- [ ] La version d'essai Vercel est construite, et `/api/health` y répond.
- [ ] La fiche concernée est à jour, dans le même envoi.
- [ ] Après publication : déploiement **Ready**, aucune nouvelle erreur, et la liste de ce que vous devez essayer.

## Compte rendu de la session de dev

```markdown
Ticket #N — terminé / partiel / bloqué
- Changé : 2 ou 3 phrases simples
- Vérifié : commandes et résultats
- Non vérifié : …
- À faire par l'utilisatrice : …
- Retour arrière : …
```
