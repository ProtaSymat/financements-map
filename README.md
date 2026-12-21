# financements-map

Une carte des financements publics autour d'un lieu : on cherche sa ville ou son adresse, et la carte montre où est allé l'argent public, par catégorie (routes, énergie, nature, bâtiments, social…). Une recherche « rond-point » retrouve les marchés de giratoires et leur montant. 

C'est le petit frère d'entreprises-map, avec la même charte graphique et les mêmes outils de mesure. Il n'y a ni serveur ni clé d'API : tout passe par des données publiques gratuites. 

## Sources

| Source | Ce qu'on y trouve | Accès |
| --- | --- | --- |
| [Fonds vert](https://www.data.gouv.fr/fr/datasets/fonds-vert-liste-des-projets-subventionnes/) | Subventions de l'État à la transition écologique depuis 2023, par commune | API tabulaire de data.gouv.fr, interrogée en direct |
| [Aides de l'ADEME](https://data.ademe.fr/datasets/les-aides-financieres-de-l'ademe) | Aides engagées depuis 2021, géolocalisées au SIRET du bénéficiaire | API data-fair de l'ADEME, filtre géographique |
| [DECP](https://data.economie.gouv.fr/explore/dataset/decp-2022-marches-valides/) | Marchés publics depuis 2019 (objet, montant HT, code CPV, titulaire) | API Explore de data.economie.gouv.fr |
| [Subventions des Régions](https://data.bretagne.bzh/explore/dataset/subventions_attribuees_scdl0/) | Bretagne et Normandie (commune du projet), Occitanie, Pays de la Loire et Centre-Val de Loire (commune citée dans l'intitulé) | API Explore des portails régionaux, API tabulaire pour la Normandie |
| [Banque des territoires](https://opendata.caissedesdepots.fr/explore/dataset/subventions-attribuees-par-la-caisse-des-depots-depuis-01012018/) | Subventions de la Caisse des dépôts depuis 2018, rattachées à la commune citée | API Explore de la Caisse des dépôts |
| [Ministère de la Culture](https://www.data.gouv.fr/fr/datasets/donnees-essentielles-des-conventions-de-subvention-5/) | Investissements depuis 2019 : restauration de monuments, musées, salles de spectacle | API tabulaire de data.gouv.fr |
| [Annonces légales (BOAMP)](https://boamp-datadila.opendatasoft.com/explore/dataset/boamp/) | Appels d'offres et résultats de marchés publiés depuis 2015 par tout acheteur public (État, Département, bailleurs sociaux…) qui citent une commune de la zone. Montant quand l'avis le donne, sinon « montant non publié » | API Explore de la DILA |
| [Subventions des collectivités (format SCDL)](https://schema.data.gouv.fr/scdl/subventions/) | Toutes les subventions publiées au format national sur data.gouv.fr : 91 financeurs (villes, intercommunalités, Départements, Régions Grand Est et Île-de-France, agence de l'eau Artois-Picardie, CNSA…), environ 174 000 subventions. Rattachées à la commune citée, ou à la commune qui verse | Préchargé en fichiers statiques par `npm run data:subventions` |
| [Projets de l'AFD](https://www.data.gouv.fr/fr/datasets/les-projets-de-lafd/) | Dons et prêts de l'Agence française de développement dans 151 pays, pour l'onglet Monde | Préchargé par `npm run data:monde`, contours des pays Natural Earth |
| [Plans de relance et France 2030](https://www.data.gouv.fr/fr/organizations/france-relance/) | Rénovation énergétique de 4 214 bâtiments de l'État, projets industriels aidés, transformation numérique des collectivités, projets culturels du plan de relance, démonstrateurs de ville durable France 2030, et plan de relance 2009 (routes, voies ferrées, établissements pour personnes âgées). Sans montant publié pour les bâtiments et l'industrie | API tabulaire de data.gouv.fr, API de la Caisse des dépôts, fichier préchargé pour 2009 |
| [Agences de l'État](https://www.data.gouv.fr/fr/datasets/subventions-allouees-en-2015-par-le-centre-national-pour-le-developpement-du-sport-cnds/) | Équipements sportifs et clubs aidés par le CNDS en 2015, opérations de rénovation de l'habitat de l'Anah, aides de l'agence de l'eau publiées par la Métropole de Lyon | API tabulaire de data.gouv.fr |
| [Dotations de l'État (DETR, DSIL)](https://www.collectivites-locales.gouv.fr/finances-locales/dotation-dequipement-des-territoires-ruraux-detr) | Listes des opérations subventionnées que chaque préfecture publie sur son site (tableurs et PDF), relevées automatiquement, et fichier national DETR 2015 des équipements sportifs. Rattachées à la commune ou à l'intercommunalité qui reçoit la dotation | Préchargé par `scripts/build_dotations.py` |
| [Fonds friches](https://www.data.gouv.fr/datasets/projets-laureats-pour-le-recyclage-foncier-des-friches-en-ile-de-france-1) | Lauréats du recyclage des friches en Île-de-France et dans les Bouches-du-Rhône, dans « Plans de relance et France 2030 » | WFS du ministère, préchargé par `scripts/build_friches.py` |
| [BD TOPO (IGN)](https://geoservices.ign.fr/bdtopo) | Routes avec leur numéro et leur gestionnaire, bâtiments, écoles, places et équipements, pour l'outil « Qu'est-ce qui est ici ? » | WFS de la Géoplateforme |
| [État aux associations](https://data.economie.gouv.fr/explore/?q=effort+financier+de+l%27%C3%A9tat+en+faveur+des+associations) | Subventions des ministères aux associations (2011 à 2016, 2018, 2023), annexe « jaune » du budget de l'État | API Explore de data.economie.gouv.fr |
| [Comptes des collectivités (OFGL)](https://data.ofgl.fr/explore/dataset/ofgl-base-communes/) | Budgets des communes, intercommunalités, Départements et Régions de 2018 à 2025, en euros et par habitant | API Explore de data.ofgl.fr |
| [Kohesio](https://kohesio.ec.europa.eu/fr/) | Projets cofinancés par l'Union européenne depuis 2014 | Pas d'accès direct depuis un navigateur : préchargé en fichiers statiques |
| API Géo, Recherche d'entreprises, Géoplateforme IGN | Communes, SIREN des acheteurs publics, fonds de carte | En direct |

Une même subvention publiée par deux sources qui se recoupent n'est comptée qu'une fois. Par exemple, une aide culturelle à une association apparaît à la fois dans les données du ministère de la Culture et dans « État aux associations ». La fiche indique alors « Aussi publié dans ». Les paires concernées sont : Région au format national et collectivités, ministère de la Culture et associations, agences de l'État et associations. Il faut le même bénéficiaire, le même montant et la même année.

## Comment la zone est construite

- **Autour du point** : les communes dont la mairie est dans le cercle, et tout ce qui est situé dans le cercle.
- **Commune seule** : le contour officiel de la commune.

Les marchés des communes de la zone sont placés à leur mairie. Ceux des autres organismes publics dont le siège est dans la zone (hôpitaux, offices HLM, régies, syndicats intercommunaux) sont placés à leur siège. Ceux de l'intercommunalité, du Département, de la Région, des syndicats mixtes et du SDIS ne sont gardés que s'ils citent une commune de la zone dans leur objet (ou par son code commune). C'est souvent le Département ou la métropole qui paie un rond-point, pas la commune.

Rien n'est écarté : les subventions de fonctionnement (dotations des lycées, aides aux associations, forfaits) sont chargées et marquées comme telles. Le filtre « Nature » permet de ne garder que les constructions, travaux et achats, ou que le fonctionnement. Seuls les montants manifestement faux (un marché national de 100 M€ rattaché à une petite commune) sont écartés.

## Rubriques

- **Projets** : la carte des financements, avec une frise des montants par année. Le bouton lecture fait défiler les années et la carte se remplit au fil du temps ; un clic sur une année ne garde qu'elle.
- **Tendances** : ce que disent les dates. Part de chaque catégorie avant et depuis les trois dernières années, et signaux thématiques (inondations, sécheresse, incendies, fortes chaleurs, érosion, glissements de terrain, énergie, accès aux soins) avec les projets correspondants. Les sources ne couvrent pas toutes les mêmes années : on compare des parts, pas des montants bruts.
- **Budget** : d'où vient l'argent de la commune et où il va, ce que chaque échelon (commune, intercommunalité, Département, Région) dépense par habitant, l'évolution des investissements depuis 2018, et la comparaison avec les communes de même taille. La carte colore les communes de la zone (ou de l'intercommunalité en mode commune seule) selon un indicateur par habitant, à la manière de la cartographie de l'OFGL.
- **Regroupements** : les financements proches les uns des autres forment une seule pastille avec leur nombre, et un clic ouvre leur liste du plus gros au plus petit montant. Le clic est tolérant : il prend la pastille la plus proche du pointeur, et une bulle au survol montre ce qui sera ouvert.
- **Qu'est-ce qui est ici ?** (outil « ? » de la carte, touche I) : un clic sur un rond-point, une école ou une place donne ce qui est construit là, qui le paie (commune, Département, Région, État, concession privée), les dépenses publiées qui le citent ou sont placées à côté, et les annonces officielles qui citent la route ou le lieu. Si aucun montant n'est publié, le site explique pourquoi et fournit une lettre de demande de documents administratifs à envoyer au bon destinataire.
- **Monde** (bouton mappemonde en bas à gauche de la carte, touche M) : l'argent public français engagé à l'étranger. La carte du monde colore chaque pays selon le montant des projets de l'AFD, les pays sans projet publié restent en gris. La liste donne, pour chaque pays, ses projets avec leur montant, leur nature (don, prêt, fonds européens confiés) et leur description. Un projet commun à plusieurs pays est réparti selon la part de chacun.
- **Lexique** : une centaine de sigles et de mots expliqués simplement. Partout dans le site, un mot souligné en pointillés affiche sa définition au survol ou au toucher.

Chaque fiche de projet a un paragraphe « En clair » : prix TTC estimé d'un marché, part payée par l'Europe, accord-cadre, découpage en lots, aide de fonctionnement.

## Catégories

Neuf catégories, définies dans `src/lib/categories.ts`. Le classement (`src/lib/classify.ts`) suit la démarche pour le Fonds vert, et le code CPV pour les marchés quand il est assez précis. Sinon, il lit l'objet du marché. Les tests sont dans `src/lib/*.test.ts`.

## Mesures

Les outils distance et surface viennent d'entreprises-map. La surface additionne les financements qu'elle contient, par catégorie. Le bouton en forme d'œil (raccourci H) masque les cercles pendant une mesure.

## Limites

- Additionner une subvention et un marché revient à mélanger deux choses : le total est donc séparé entre subventions et marchés publics.
- Le montant d'un accord-cadre est un plafond sur plusieurs années, pas une dépense réelle. Les montants absurdes, comme un marché national UGAP rattaché à une petite commune, sont écartés.
- La DETR et la DSIL ne sont pas publiées en données ouvertes au niveau national.
- Les Régions Auvergne-Rhône-Alpes, Bourgogne-Franche-Comté, Hauts-de-France, Nouvelle-Aquitaine et Provence-Alpes-Côte d'Azur ne publient pas leurs subventions avec l'objet et le lieu du projet. Grand Est et Île-de-France les publient sans le lieu : seules celles dont l'intitulé ou le bénéficiaire cite une commune sont placées.
- La plupart des communes et des Départements ne publient pas leurs subventions, même si la loi les y oblige au-delà de 23 000 €.
- Les agences de l'eau (sauf Artois-Picardie) et l'Agence nationale du sport publient leurs aides en PDF de délibérations, pas en données. Le Fonds friches ne publie ses lauréats qu'en pages web, et l'Anah ne publie pas ses aides logement par logement.
- À l'étranger, seuls les projets de l'AFD sont publiés projet par projet. Les contributions à l'ONU, aux banques de développement et au budget d'aide européen ne le sont pas.

## Lancer le projet

```bash
npm install
npm run dev
npm test
npm run lint
npm run build
```

Pour mettre à jour les fonds européens (environ trois minutes) :

```bash
npm run data:europe
```

Le site est publié sur GitHub Pages par `.github/workflows/pages.yml`, à chaque push et chaque lundi à 4 h (UTC). Le robot régénère toutes les données (`npm run data`), avec un cache des téléchargements gardé entre deux passages, puis construit et publie le site. Les sources fragiles (préfectures, Fonds friches) ne bloquent pas la publication : en cas de panne, la carte garde ce qu'elle avait.

Pour mettre à jour les subventions des collectivités (recensement des fichiers, puis téléchargement, environ vingt minutes) et les projets dans le monde :

```bash
npm run data:subventions
npm run data:monde
```

Les sources lentes de data.gouv.fr (patrimoine et culture, Fonds vert, plans de relance, Anah, CNDS) sont préchargées en fichiers par département dans `public/data/tab`. La carte les lit d'abord, et interroge data.gouv.fr seulement si un fichier manque. Pour les mettre à jour (environ une minute) :

```bash
npm run data:mirror
```

Les réponses des autres services sont gardées sept jours dans le navigateur : une zone déjà consultée s'affiche presque immédiatement.

Les fichiers de `public/data` ne sont pas versionnés : ils se régénèrent avec `npm run data`, qui enchaîne tous les scripts. Le robot GitHub les génère avant chaque publication. Les données de plus de sept jours sont retéléchargées. Si une source principale échoue, la publication est annulée et la version précédente du site reste en ligne.
