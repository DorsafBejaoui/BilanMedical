# Modules

Écrans dans `client/src/pages/`, menu et routes dans `client/src/App.jsx`, appels dans `client/src/api.js`, serveur dans `server/src/index.js`.

| Menu | Écran | Serveur | Tables |
|---|---|---|---|
| Tableau de bord `/` | `Dashboard.jsx` | `/api/stats` | plusieurs |
| Synthèse santé `/synthese` | `Synthese.jsx` | `synthesis.js`, `context.js`, `insights.js` | plusieurs |
| Bilans sanguins `/bilans-sanguins` | `BilansSanguins.jsx` | `blood.js`, `catalog.js` | `blood_tests`, `blood_results`, `marker_references` |
| Rapports Médicaux `/radiologie` | `Radiologie.jsx` | routes dans `index.js`, `reportSummary.js` | `radiology_reports` |
| Médicaments `/medicaments` | `Medicaments.jsx` | `crud.js` | `medications` |
| Rendez-vous `/rendez-vous` | `RendezVous.jsx` | `crud.js` | `appointments` |
| Résumés médicaux `/resumes` | `Resumes.jsx` | `crud.js` | `summaries` |
| Mon profil `/profil` | `Profil.jsx` | `/api/profile`, `/api/profile/activities`, `auth.js` | `profiles`, `profile_activities`, `site_auth` |

## Ce qui n'est pas évident

- **Profils** (`ProfileSelect.jsx`, `profiles.js`) : le profil choisi est mémorisé dans le navigateur et envoyé dans l'en-tête `X-Profile-Id`, exigé par presque toutes les routes `/api/*`. Supprimer un profil efface en cascade toutes ses données ; le dernier ne peut pas être supprimé.
- **Tableau de bord** : cinq compteurs, marqueurs hors plage avec conseil, prochain rendez-vous « à venir », dernier rapport médical. **Aucun graphique.**
- **Bilans sanguins** : trois vues (résumé par thème avec courbes et impression PDF, rapports, valeurs usuelles).
- **Rapports Médicaux** : le résumé et les « messages clés » sont recalculés à chaque affichage, jamais enregistrés. Import PDF jusqu'à 20 Mo en local (sur Vercel, la limite de la plateforme, environ 4,5 Mo par envoi, s'applique d'abord ; non testé).
- **Médicaments** : la date de fin est calculée à l'écran (début + durée), puis enregistrée.
- **Rendez-vous** : le statut ne change pas tout seul une fois la date passée.
- **Sécurité** (web seulement) : voir [ARCHITECTURE.md](../../ARCHITECTURE.md#authentification-web).

## Écrans présents dans le code mais inaccessibles

`Suivi.jsx` (mesures : poids, tension, glycémie… avec courbe) et `Bilans.jsx` (bilans en texte libre) ne sont **ni dans le menu ni dans les routes**. Leurs tables (`measurements`, `bilans`) et leurs routes serveur existent toujours. La synthèse lit encore le dernier poids de `measurements` si le profil n'en a pas. Les réactiver ou les retirer est un choix à poser à l'utilisatrice.
