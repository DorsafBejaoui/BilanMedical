---
name: cloturer-ticket
description: Session PM. Publie un ticket terminé, vérifie le site et met le tableau de bord à jour. À utiliser quand l'utilisatrice dit « Publier » ou demande de clore un ticket.
---

Condition : l'utilisatrice a dit de publier **ce** ticket. Sinon, lui présenter le compte rendu en langage simple et demander.

1. Lire la pull request : « Non vérifié » est-il acceptable ? Répond-elle au critère du ticket ? `ci` est-elle verte sur le dernier commit ?
2. Schéma de base modifié : suivre `.claude/rules/base-de-donnees.md` avant de fusionner.
3. Fusionner, une pull request à la fois.
4. Vérifier le site : déploiement `READY`, vérification GitHub `apres-mise-en-ligne` verte, aucune nouvelle erreur Vercel dans les minutes qui suivent.
5. En cas de problème : annuler d'abord (`git revert` de la fusion, par pull request), chercher la cause ensuite.
6. Dans une seule pull request de documentation, groupée avec d'autres si possible : ticket à ✅ dans `docs/PROJECT.md`, bug et cause au journal, choix de l'utilisatrice dans `decisions.md`.
7. Dire à l'utilisatrice ce qui a changé, ce qu'elle peut essayer et où. Proposer d'archiver la session de dev.
