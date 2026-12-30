# Modèle de données

Les colonnes ne sont pas recopiées ici. Références : [`server/src/db/sqlite.js`](../../../server/src/db/sqlite.js) (local, créé et migré au démarrage) et [`migration/schema.sql`](../../../migration/schema.sql) (Postgres, appliqué à la main).

```
profiles ─┬─ blood_tests ── blood_results
          ├─ marker_references   (clé : profil + marqueur)
          ├─ radiology_reports
          ├─ medications
          ├─ appointments
          ├─ summaries
          ├─ profile_activities
          ├─ measurements        (écran inaccessible)
          └─ bilans              (écran inaccessible)
site_auth   (mot de passe du site ; une ligne ; inutilisée en local)
auth_limits (compteurs de tentatives de connexion ; inutilisée en local)
```

- Toute donnée personnelle porte un `profile_id` (`blood_results` passe par `blood_test_id`). Suppressions en cascade.
- Les dates sont stockées en **texte** au format ISO.
- `blood_results` garde pour chaque valeur son unité et sa plage **au moment de la saisie**. `marker_references` ne contient que les plages personnalisées.
- Les bases locale et web sont **indépendantes** (copie unique en décembre 2026). Ne pas relancer les scripts de `migration/` sans demande explicite.

## Ajouter ou modifier un champ

1. `sqlite.js` : le `CREATE TABLE` **et** un `ALTER TABLE` pour les bases existantes (voir les migrations en place).
2. `migration/schema.sql`, puis appliquer la migration sur Supabase.
3. La liste des champs autorisés dans `index.js` (`crudRouter`, `PROFILE_FIELDS`, `RADIO_FIELDS`) ou `profiles.js` ; sinon le champ est ignoré en silence.
4. L'écran.

`schema.sql` permet de recréer la base entière. La RLS (protection par ligne) est active sur les 13 tables, sans règle : seul le serveur, par sa connexion directe, lit les données. **Toute nouvelle table doit avoir la RLS activée.**

`npm run test:web` compare les colonnes des deux bases et vérifie la RLS ; les tests signalent aussi une table oubliée dans la sauvegarde ou dans le contrôle de cloisonnement. Ils ne voient **pas** la base Supabase réelle : appliquer la migration reste une étape à la main.

Le code SQL doit rester compatible avec les deux bases : paramètres `?`, horodatages calculés en JavaScript.
