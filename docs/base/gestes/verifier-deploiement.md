# Vérifier un déploiement

Chaque envoi de code sur la branche `claude/epic-thompson-q8ujca` met le site à jour **automatiquement**, même s'il ne s'agit que de documentation.

1. Sur https://vercel.com, ouvrez le projet **bilanmedical-web** → **Deployments**.
2. La ligne la plus récente marquée **Production** doit être **Ready**, avec la description de la modification attendue. **Error** : le site reste sur la version d'avant ; signalez-le à Claude.
3. Ouvrez **https://bilanmedical-web.vercel.app** (uniquement cette adresse), faites `Ctrl + F5`.
4. Connectez-vous et essayez **la chose qui a changé**.

Les autres adresses en `vercel.app` peuvent montrer une version figée.

⚠️ Les essais « **Preview** » utilisent, d'après [PROJECT.md](../../PROJECT.md#variables-denvironnement-vercel-production--preview), les mêmes réglages que le site réel, donc **les mêmes données** : ne supprimez rien « pour essayer ».

## Après un changement de réglage

Une variable d'environnement modifiée sur Vercel ne prend effet qu'après un **nouveau déploiement** : **Deployments** → `⋯` sur la dernière ligne → **Redeploy**.
