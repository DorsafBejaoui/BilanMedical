# Revenir en arrière

Cela annule un changement de **code**. Les **données** ne reviennent pas en arrière ([sauvegarde](sauvegarde.md)).

## Le site : solution rapide (Vercel)

La formule gratuite ne permet de revenir **qu'au déploiement de production juste précédent**.

⚠️ Vérifiez d'abord que ce précédent est bien différent : après une simple mise à jour de documentation, il contient la même application, et le retour ne changerait rien.

1. Vercel → **bilanmedical-web** → page du projet → **Instant Rollback**.
2. Confirmez, puis [vérifiez](verifier-deploiement.md).
3. **Important :** après un retour en arrière, les nouveaux envois de code ne sont plus mis en ligne automatiquement. Une fois le problème corrigé, utilisez **Undo Rollback** (ou **Promote to Production** sur le nouveau déploiement).

Source : [documentation Vercel](https://vercel.com/docs/instant-rollback). Non essayé sur ce projet.

## Le site : solution durable

Demandez à Claude : « annule la modification *…* ». Il crée un commit inverse, ce qui fonctionne quel que soit l'âge de la modification.

## L'app du PC

[Sauvegardez](sauvegarde.md), arrêtez l'application, puis :

```bat
git log --oneline -10
git checkout IDENTIFIANT
npm run install:all
npm run dev
```

`IDENTIFIANT` est le code de 7 caractères de la version voulue. Pour revenir à la version récente :

```bat
git checkout claude/epic-thompson-q8ujca
```
