// postinstall : reconstruit les modules natifs pour Electron après `npm install`.
// Ignoré sur Vercel (variable VERCEL définie automatiquement) : un déploiement
// web n'a rien à faire avec Electron, et electron-builder échouerait ou
// ralentirait le build pour rien sur ce type d'environnement.
import { execSync } from 'child_process';

if (process.env.VERCEL) {
  console.log('postinstall: déploiement Vercel détecté, electron-builder ignoré.');
  process.exit(0);
}

execSync('electron-builder install-app-deps', { stdio: 'inherit' });
