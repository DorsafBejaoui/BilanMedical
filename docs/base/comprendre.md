# Comprendre votre projet

**Suivi Ma Santé** est un carnet de santé familial : bilans sanguins, rapports médicaux, médicaments, rendez-vous, résumés, avec un profil par membre de la famille.

## Une application, deux versions

| | Sur votre PC | Sur internet |
|---|---|---|
| Comment y aller | `npm run dev`, puis http://localhost:5173 ([fiche](gestes/app-locale.md)) | https://bilanmedical-web.vercel.app |
| Où sont les données | Un fichier sur votre PC : `data\bilanmedical.db` | Une base en ligne (Supabase) |
| Mot de passe | Aucun | Un seul, partagé par la famille |
| Lire un PDF **scanné** (photo) | Oui | Non |

⚠️ **Les deux versions ne se synchronisent pas.** Les données du PC ont été copiées **une fois** vers internet en décembre 2026. Depuis, ce que vous saisissez d'un côté n'apparaît pas de l'autre.

Le **code** (la façon dont l'application fonctionne) est le même des deux côtés. Les **données** (ce que vous saisissez) sont séparées.

## Qui fait quoi

| Service | Rôle |
|---|---|
| GitHub | Range le code et son historique. Le dépôt est **public** : tout le monde peut le lire |
| Vercel | Met le site en ligne à partir du code |
| Supabase | Garde les données du site |
| Resend | Envoie l'email « mot de passe oublié » |

## Comment le projet évolue

Une session Claude « PM » recueille vos demandes et les découpe en tickets ; une session « dev » réalise un ticket. La liste des tickets est dans [PROJECT.md](../PROJECT.md).

## À garder en tête

- **Les valeurs lues dans un PDF sont un brouillon.** Vérifiez la date et les unités avant d'enregistrer ([pourquoi](technique/extraction-pdf.md#à-vérifier-à-chaque-import)).
- **Les conseils affichés sont automatiques**, fondés sur des règles simples : ils ne remplacent pas un médecin.
- **Supprimer un profil efface toutes ses données**, sans retour possible. [Sauvegardez](gestes/sauvegarde.md) avant.
