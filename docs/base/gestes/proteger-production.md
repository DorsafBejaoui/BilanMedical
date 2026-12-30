# Verrouiller la mise en ligne (à faire une fois, 2 minutes)

Sans ce verrou, « toujours passer par les contrôles » n'est qu'une consigne donnée à Claude. Avec lui, GitHub **refuse** toute mise en ligne qui n'a pas réussi le contrôle `ci`. Claude ne peut pas le poser à votre place : GitHub le réserve à la propriétaire du dépôt.

1. Ouvrez [ce fichier](https://github.com/DorsafBejaoui/BilanMedical/blob/claude/epic-thompson-q8ujca/.github/regle-production.json) et cliquez sur l'icône de téléchargement (⬇, en haut à droite du texte).
2. Ouvrez [la page des règles](https://github.com/DorsafBejaoui/BilanMedical/settings/rules).
3. **New ruleset** → **Import a ruleset** → choisissez le fichier `regle-production.json`.
4. En bas de la page : **Create**.

La règle « Production protégée » doit apparaître avec la mention **Active**. Dites-le à Claude, qui vérifiera.

**Pour l'enlever :** même page → cliquez sur la règle → *Enforcement status* → **Disabled** → **Save changes**.

L'import n'a pas été essayé sur ce projet. S'il échoue, copiez le message à Claude.
