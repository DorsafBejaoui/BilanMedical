---
paths:
  - "api/**"
  - "vercel.json"
---

Lire « Pièges Vercel » dans `docs/ARCHITECTURE.md` avant de modifier. En bref :

- une seule fonction, `api/index.js`, reçoit tout `/api/*` grâce à la **première** réécriture : ne pas ajouter de fichier dans `api/`, ne pas déplacer cette règle ;
- toute page de `client/src/App.jsx` a sa réécriture vers `/index.html` ;
- le site tourne avec Node 26 : `npm run test:web` est relancé avec cette version par la CI.
