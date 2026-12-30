---
name: verifier
description: Session de dev. Contrôles à faire à la fin d'un ticket, avant d'ouvrir ou de mettre à jour la pull request.
---

1. Intégrer la production : `git fetch origin claude/epic-thompson-q8ujca && git merge origin/claude/epic-thompson-q8ujca`.
2. `npm test`, `npm run test:web`, `npm run build:client`. En cas d'échec, corriger la cause ; ne jamais désactiver ni affaiblir un test pour passer.
3. Bug corrigé : son test échoue-t-il vraiment sans la correction ? L'essayer.
4. Écran modifié : capture Playwright avec des données **inventées**, en largeur bureau, en largeur téléphone et en faible hauteur (la barre latérale a déjà caché un bouton). La regarder.
5. Texte affiché modifié : est-il vrai sur le site **et** dans l'app du PC ?
6. Relire `git diff origin/claude/epic-thompson-q8ujca` en entier : aucun secret, aucune donnée réelle, rien hors du ticket, fiche de `docs/base/` à jour.
7. `/code-review`. En plus, `/security-review` si le ticket touche la connexion, les profils ou l'import de fichiers.
8. Ouvrir la pull request vers `claude/epic-thompson-q8ujca` en remplissant le modèle, et attendre que `ci` soit verte. Ne pas fusionner.

« Non vérifié » se remplit honnêtement : une ligne oubliée ici est un bug découvert par l'utilisatrice.
