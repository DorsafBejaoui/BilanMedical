# Sauvegarder et retrouver vos données

## Où sont vos données

| Version | Emplacement |
|---|---|
| App lancée avec `npm run dev` (la vôtre) | `data\bilanmedical.db`, dans le dossier du projet |
| App **installée** par l'installeur Windows | Un **autre** fichier, dans `%APPDATA%` (dossier de l'application) |
| Site internet | Chez Supabase |

À côté du fichier peuvent exister `bilanmedical.db-wal` et `bilanmedical.db-shm` : ils contiennent des saisies récentes. **Copiez toujours les trois ensemble.**

## Sauvegarder (PC)

Arrêtez l'application, placez-vous dans le dossier du projet, puis (changez la date) :

```bat
mkdir "%USERPROFILE%\sauvegarde-sante\2026-12-29"
copy data\bilanmedical.db* "%USERPROFILE%\sauvegarde-sante\2026-12-29\"
```

La sauvegarde est volontairement **hors** du dossier du projet, pour ne jamais partir sur GitHub. Pensez à en garder une sur une clé USB : ce sont des données médicales en clair.

## Restaurer (PC)

Arrêtez l'application. L'ancien dossier est seulement renommé, rien n'est effacé :

```bat
ren data data-avant-restauration
mkdir data
copy "%USERPROFILE%\sauvegarde-sante\2026-12-29\bilanmedical.db*" data\
```

Ne publiez pas `data-avant-restauration` : supprimez-le, ou déplacez-le hors du projet, une fois la restauration vérifiée.

## Données du site internet

La sauvegarde ci-dessus ne les couvre **pas** : elles sont distinctes. L'application n'a pas de bouton d'export, et la formule gratuite de Supabase ne fournit pas de sauvegarde automatique téléchargeable (non vérifié sur votre compte).

## Fichier d'export de décembre

S'il existe encore un fichier `migration\export.json` sur votre PC, il contient toutes vos données en clair. Il est ignoré par Git ; vous pouvez le supprimer avec `del migration\export.json`.
