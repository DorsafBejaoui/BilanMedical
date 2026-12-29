# Conseils automatiques

Tout repose sur des **règles et des mots-clés écrits à la main**, sans intelligence artificielle. Ces contenus touchent à la santé : n'en changez aucun sans demande explicite de l'utilisatrice.

| Contenu | Fichier |
|---|---|
| Message par marqueur trop haut ou trop bas (message générique à défaut) | [`insights.js`](../../../server/src/insights.js) |
| Dépistages, IMC, conseils généraux | [`synthesis.js`](../../../server/src/synthesis.js) |
| Traitements et examens repérés dans les résumés et médicaments | [`context.js`](../../../server/src/context.js) |
| Résumé des rapports médicaux | [`reportSummary.js`](../../../server/src/reportSummary.js) |

## Dépistages (selon le code)

Affichés seulement si le **sexe** et la **date de naissance** du profil sont renseignés.

| Dépistage | Qui | Rythme calculé |
|---|---|---|
| Mammographie | Femmes 50–74 ans (« à discuter » de 40 à 49 et après 74) | 2 ans |
| Col de l'utérus | Femmes 25–65 ans | 3 ans avant 30 ans, puis 5 ans |
| Colorectal | 50–74 ans (« à discuter » dès 45 avec antécédents) | 2 ans |
| Aorte abdominale | Hommes 65–75 ans fumeurs ou ex-fumeurs | « à discuter » |

Le code les présente comme des repères HAS ; leur actualité n'a pas été contrôlée.

## Limites de la détection par mots-clés

- **Traitements** : un mot suffit. « J'ai arrêté la statine » est repéré comme un traitement (déduit : aucune gestion de la négation).

## Résumé des rapports médicaux

Le résumé vient de la conclusion saisie, sinon du texte du PDF. Jusqu'à 6 phrases sont classées urgent / à surveiller / rassurant selon leurs mots. La négation n'est gérée que partiellement, et un mot comme « masse » peut déclencher une alerte à tort (déduit). Il faut lire le rapport complet.
