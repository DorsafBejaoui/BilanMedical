# Mot de passe du site

Il ne concerne que le site internet ; l'app du PC n'en a pas. Il est unique pour toute la famille.
**Ne l'écrivez jamais dans une conversation ni dans un fichier du projet.**

## Le changer

Sur le site : **Mon profil → 🔒 Sécurité**. Saisissez l'actuel, puis deux fois le nouveau (8 caractères minimum). Cet appareil reste connecté ; **tous les autres devront se reconnecter** avec le nouveau mot de passe.

## Enregistrer l'email de récupération (à faire avant d'en avoir besoin)

Même écran. Utilisez **l'adresse de votre compte Resend** : avec la formule actuelle, l'email ne part qu'à celle-là (d'après [ARCHITECTURE.md](../../ARCHITECTURE.md#authentification-web)). Le champ reste vide quand vous revenez sur la page : c'est normal, il n'affiche pas l'adresse enregistrée.

## Mot de passe oublié

Page de connexion → **Mot de passe oublié ?** → **Envoyer le lien**. Le lien est valable 30 minutes. Regardez aussi les indésirables. Le message affiché est le même qu'un email soit enregistré ou non. Le nouveau mot de passe déconnecte tous les appareils. Seul le lien du **dernier** email reçu fonctionne.

## « Trop de tentatives. Réessayez dans… »

Après 10 mots de passe faux, il faut attendre 15 minutes au plus ; après 3 demandes d'email, une heure au plus. Le message indique le temps restant, et insister ne le rallonge pas. Les appareils déjà connectés continuent de fonctionner.

## Dernier recours : aucun email ne part

Il faut avoir accès à votre compte Supabase, et que le projet soit [réveillé](supabase-en-pause.md).

1. Dans l'Invite de commandes, dans le dossier du projet, fabriquez l'« empreinte » du nouveau mot de passe (évitez les caractères `"`, `%` et `^`) :
   ```bat
   node -e "console.log(require('bcryptjs').hashSync(process.argv[1],10))" "VotreNouveauMotDePasse"
   ```
2. Copiez la ligne obtenue (elle commence par `$2`).
3. Sur Supabase : projet **bilanmedical-web** → **SQL Editor**, collez-la à la place de `COLLER_ICI`, puis **Run** :
   ```sql
   update site_auth set password_hash = 'COLLER_ICI', session_version = session_version + 1,
     reset_token = null, reset_token_expires = null;
   delete from auth_limits;
   ```
4. Connectez-vous avec le nouveau mot de passe, puis fermez la fenêtre de commandes (`exit`).

L'étape 1 a été testée ; les étapes sur Supabase ne l'ont pas été.
