# Lancer et mettre à jour l'app sur votre PC

Toutes les commandes se tapent dans **l'Invite de commandes** (`cmd.exe`), une ligne à la fois.
Les commandes ont été essayées sous Linux, **pas sur Windows**.

## Lancer

```bat
cd /d C:\chemin\vers\BilanMedical
npm run dev
```

(Remplacez le chemin par celui de votre dossier.) Ouvrez http://localhost:5173. Laissez la fenêtre ouverte tant que vous utilisez l'application.

**Arrêter :** `Ctrl + C` dans la fenêtre, puis `O` si Windows demande confirmation.

## Mettre à jour

1. Arrêtez l'application.
2. **[Sauvegardez vos données](sauvegarde.md).**
3. Vérifiez où vous en êtes :
   ```bat
   git branch --show-current
   git status
   ```
   La branche attendue est `claude/epic-thompson-q8ujca`. Si elle est différente, si `git status` liste des fichiers modifiés, ou si `git` n'est pas reconnu : **arrêtez-vous et demandez à Claude** en lui copiant le message.
4. Récupérez la nouvelle version et installez :
   ```bat
   git pull origin claude/epic-thompson-q8ujca
   npm run install:all
   npm run dev
   ```
5. Ouvrez l'application et vérifiez que vos données sont là.

## Si le serveur ne démarre pas : « NODE_MODULE_VERSION »

L'écran se charge mais aucune donnée n'apparaît, et la fenêtre affiche `compiled against a different Node.js version`. Arrêtez, puis :

```bat
cd server
npm install
cd ..
npm run dev
```

Cela peut arriver après un changement de version de Node ([explication](../technique/pieges.md#deux-versions-de-sqlite)). `npm run install:all` fait maintenant cette étape tout seul.

## Autres cas

| Message | Que faire |
|---|---|
| `EADDRINUSE` (port déjà utilisé) | L'application tourne déjà dans une autre fenêtre : fermez-la |
| L'application démarre mais elle est vide | Ne saisissez rien. Voir [où sont les données](sauvegarde.md#où-sont-vos-données) |
