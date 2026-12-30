# Vérifier un déploiement

Chaque publication met le site à jour **automatiquement**, puis un contrôle vérifie que le site répond.

**Le plus simple :** ouvrez la page [apres-mise-en-ligne](https://github.com/DorsafBejaoui/BilanMedical/actions/workflows/apres-mise-en-ligne.yml). Première ligne avec une coche verte ✅ : la dernière publication est en ligne et répond. Croix rouge ❌ : signalez-le à Claude.

Ce contrôle ne se connecte pas : il ne voit pas vos données et ne remplace pas votre essai (étape 4).

## Dans le détail, sur Vercel

1. Sur https://vercel.com, ouvrez le projet **bilanmedical-web** → **Deployments**.
2. La ligne la plus récente marquée **Production** doit être **Ready**, avec la description de la modification attendue. **Error** : le site reste sur la version d'avant ; signalez-le à Claude.
3. Ouvrez **https://bilanmedical-web.vercel.app** (uniquement cette adresse), faites `Ctrl + F5`.
4. Connectez-vous et essayez **la chose qui a changé**.

Les autres adresses en `vercel.app` peuvent montrer une version figée.

Les essais « **Preview** » n'ont pas de base de données : l'écran de connexion s'affiche, mais aucun mot de passe n'y fonctionne. C'est normal, et cela protège vos données.

## Après un changement de réglage

Une variable d'environnement modifiée sur Vercel ne prend effet qu'après un **nouveau déploiement** : **Deployments** → `⋯` sur la dernière ligne → **Redeploy**.
