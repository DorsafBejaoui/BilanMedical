# Extraction des PDF et valeurs usuelles

Code : [`server/src/blood.js`](../../../server/src/blood.js). Marqueurs, unités, plages par défaut et synonymes : [`server/src/catalog.js`](../../../server/src/catalog.js) (17 thèmes).

## Déroulé d'un import de bilan sanguin

1. Lecture du texte du PDF.
2. Moins de 20 caractères utiles (scan) : OCR en français, 15 pages maximum, **en local seulement** (`OCR_ENABLED`).
3. Recherche de chaque marqueur du catalogue par son nom ou un synonyme (sans casse ni accents), les noms longs d'abord. La valeur est le premier nombre isolé après le nom, sur la même ligne.
4. La plage est lue après `N:` s'il existe, sinon sur le reste de la ligne (`a - b`, `a à b`, `< b`, `> a`) ; à défaut, celle du catalogue.
5. Le résultat est un **brouillon** : rien n'est enregistré avant validation.

## À vérifier à chaque import

- **La date** : c'est la **première** date `jj/mm/aaaa` du document. Ce peut être la date de naissance ou d'édition (reproduit sur un texte fictif).
- **Les unités** : l'unité affichée est **toujours celle du catalogue**, pas celle du PDF. Un laboratoire en `mmol/L` donne une valeur étiquetée `g/L` (reproduit). Si la plage vient alors du catalogue, le statut « bas / élevé » est faux.
- **Les marqueurs** : des synonymes très courts (`CF`, `FR`, `VS`, `TG`, `CK`) peuvent attraper un mot sans rapport, par exemple « cf. » (déduit du code). Des marqueurs hors catalogue sont ignorés.

## Quelle plage est utilisée ?

| Écran | Plage appliquée |
|---|---|
| Résumé par thème, tableau de bord, synthèse | La plage **personnalisée** du profil si elle existe ; sinon celle du bilan le plus récent |
| Vue « Rapports » | Toujours celle **enregistrée avec le bilan**, même si une plage personnalisée existe |
| Formulaire et import PDF | Celle du PDF ou du catalogue ; la plage personnalisée n'est pas proposée |

Les plages du catalogue sont des **repères indicatifs**, identiques pour tous : ni le sexe ni l'âge ne sont pris en compte. Celles de votre laboratoire font foi.

## Personnaliser les plages (CSV)

Vue « Valeurs usuelles » : **Modèle CSV**, remplir, **Importer CSV**. En-tête reconnu : `Marqueur`, `Min`, `Max`, `Unité` (séparateur `;` ou `,`).

- Le nom doit être **exactement** celui du catalogue, sinon la ligne est enregistrée mais n'a aucun effet.
- Une ligne sans min ni max est signalée et ignorée.
- Le fichier est lu en UTF-8. Depuis Excel, enregistrez en **CSV UTF-8**, sinon les accents sont abîmés (`Cholest�rol`). C'est probablement l'origine des doublons décrits au [journal, bug 9](../../PROJECT.md#journal-des-bugs-identifiés-et-corrigés) (déduit).

## Rapports médicaux

Même extraction de texte et même OCR (route `/api/radiology/import` dans `index.js`), sans recherche de marqueurs : voir [Conseils automatiques](conseils.md#résumé-des-rapports-médicaux).
