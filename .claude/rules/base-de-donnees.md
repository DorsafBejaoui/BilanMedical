---
paths:
  - "server/src/db/**"
  - "migration/**"
---

Suivre « Ajouter ou modifier un champ » dans `docs/base/technique/donnees.md`. En bref :

- `sqlite.js` et `migration/schema.sql` changent **ensemble** ; `npm run test:web` compare les deux ;
- `sqlite.js` s'exécute sur la vraie base du PC à chaque démarrage : uniquement des ajouts, jamais de suppression ni de renommage ;
- appliquer un changement sur Supabase demande l'accord de l'utilisatrice et une sauvegarde faite juste avant (Mon profil → Télécharger mes données). L'appliquer **avant** de publier le code qui en a besoin.
