---
name: lancer-ticket
description: Session PM. Transforme un besoin ou un bug en ticket clair, puis ouvre la session de dev. À utiliser quand l'utilisatrice décrit une idée, un bug, ou demande de lancer un ticket.
---

1. **Comprendre.** Reformuler le besoin en une phrase. Poser une question seulement si deux réponses mèneraient à deux applications différentes.
2. **Vérifier que ce n'est pas déjà fait ou déjà tranché** : backlog de `docs/PROJECT.md`, `docs/base/technique/decisions.md`.
3. **Écrire le ticket** dans `docs/PROJECT.md`, avec le modèle de `docs/base/usine.md`. Le critère de vérification doit pouvoir échouer. Trop gros pour une session : découper. Ticket de sécurité : titre seul, le dépôt est public.
4. **Vérifier qu'aucune session ouverte ne touche aux mêmes fichiers** ; sinon, attendre.
5. **Ouvrir une session de dev** (`create_session`) :
   - titre `Ticket N — sujet` ; dépôt du projet ; `source_revision` : `claude/epic-thompson-q8ujca` ; `outcome_branch` : `claude/ticket-N-sujet` ;
   - modèle `sonnet` par défaut ; `opus` pour la sécurité, le schéma de base, Vercel, ou un bug qui a résisté à deux essais ;
   - message : le ticket entier (elle ne voit pas cette conversation), les détails de sécurité s'il y en a, et « Termine avec `/verifier`, puis ouvre une pull request et rends compte. Ne fusionne pas. »
6. **Passer le ticket à 🔄** et dire à l'utilisatrice, en deux phrases, ce qui est lancé.
