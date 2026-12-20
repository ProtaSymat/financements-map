export type TermGroup = "acteurs" | "achats" | "argent" | "fonds" | "codes" | "projets";

export interface Term {
  id: string;
  label: string;
  full?: string;
  plain: string;
  group: TermGroup;
  match: string;
  caseSensitive?: boolean;
}

export const TERM_GROUPS: Record<TermGroup, string> = {
  acteurs: "Qui dépense",
  achats: "Comment l'argent est dépensé",
  argent: "D'où vient l'argent",
  fonds: "Fonds et programmes",
  projets: "Mots des projets",
  codes: "Codes et identifiants",
};

export const TERMS: Term[] = [
  { id: "epci", label: "EPCI", full: "Établissement public de coopération intercommunale", plain: "Regroupement de communes qui mettent en commun des services : routes, déchets, eau, transports, développement économique. Communauté de communes, d'agglomération, urbaine ou métropole.", group: "acteurs", match: "EPCI" },
  { id: "cc", label: "CC", full: "Communauté de communes", plain: "Intercommunalité de communes rurales ou de petites villes. Elle gère souvent les déchets, l'économie et une partie des routes.", group: "acteurs", match: "CC|Cc", caseSensitive: true },
  { id: "ca", label: "CA", full: "Communauté d'agglomération", plain: "Intercommunalité autour d'une ville moyenne, d'au moins 50 000 habitants. Elle gère les transports, les déchets, l'eau, l'économie.", group: "acteurs", match: "CA", caseSensitive: true },
  { id: "cu", label: "CU", full: "Communauté urbaine", plain: "Intercommunalité d'au moins 250 000 habitants, avec plus de compétences qu'une agglomération.", group: "acteurs", match: "CU", caseSensitive: true },
  { id: "metropole", label: "Métropole", plain: "La forme d'intercommunalité la plus intégrée, autour des grandes villes. Elle paie souvent la voirie, les ronds-points, les transports et l'eau à la place des communes.", group: "acteurs", match: "m[ée]tropole" },
  { id: "departement", label: "Département", full: "Conseil départemental", plain: "Collectivité qui gère les routes départementales, les collèges, l'aide sociale (RSA, personnes âgées, handicap) et les pompiers.", group: "acteurs", match: "d[ée]partement" },
  { id: "region", label: "Région", full: "Conseil régional", plain: "Collectivité qui gère les lycées, les trains régionaux, la formation professionnelle, l'aide aux entreprises et une partie des fonds européens.", group: "acteurs", match: "r[ée]gion(?!al)" },
  { id: "sdis", label: "SDIS", full: "Service départemental d'incendie et de secours", plain: "Les pompiers du département, financés par le Département et les communes.", group: "acteurs", match: "SDIS" },
  { id: "ccas", label: "CCAS", full: "Centre communal d'action sociale", plain: "Service social de la commune : aides d'urgence, personnes âgées, logement.", group: "acteurs", match: "CCAS" },
  { id: "cias", label: "CIAS", full: "Centre intercommunal d'action sociale", plain: "Le CCAS, mais à l'échelle de l'intercommunalité.", group: "acteurs", match: "CIAS" },
  { id: "sivu", label: "SIVU", full: "Syndicat intercommunal à vocation unique", plain: "Plusieurs communes qui s'associent pour une seule mission : une école, une piscine, l'eau.", group: "acteurs", match: "SIVU" },
  { id: "sivom", label: "SIVOM", full: "Syndicat intercommunal à vocation multiple", plain: "Plusieurs communes associées pour plusieurs missions à la fois.", group: "acteurs", match: "SIVOM" },
  { id: "syndicat-mixte", label: "Syndicat mixte", plain: "Organisme qui associe plusieurs collectivités (communes, intercommunalités, Département) autour d'une mission : eau, énergie, rivières, transports, numérique.", group: "acteurs", match: "syndicat mixte|SMO|SMEA" },
  { id: "petr", label: "PETR", full: "Pôle d'équilibre territorial et rural", plain: "Regroupement d'intercommunalités rurales qui portent des projets de territoire, souvent avec des fonds européens LEADER.", group: "acteurs", match: "PETR" },
  { id: "eptb", label: "EPTB", full: "Établissement public territorial de bassin", plain: "Organisme qui gère une rivière ou un fleuve sur tout son bassin : crues, digues, qualité de l'eau.", group: "acteurs", match: "EPTB" },
  { id: "sde", label: "SDE", full: "Syndicat départemental d'énergie", plain: "Syndicat qui gère les réseaux électriques, l'éclairage public et les bornes de recharge pour les communes du département.", group: "acteurs", match: "SDE[A-Z]*|SYDE[A-Z]*" },
  { id: "oph", label: "OPH", full: "Office public de l'habitat", plain: "Bailleur social public qui construit et gère des logements HLM.", group: "acteurs", match: "OPH|OPAC" },
  { id: "hlm", label: "HLM", full: "Habitation à loyer modéré", plain: "Logement social à loyer plafonné, construit avec l'aide de l'argent public.", group: "acteurs", match: "HLM" },
  { id: "sem", label: "SEM", full: "Société d'économie mixte", plain: "Entreprise dont les collectivités détiennent la majorité, avec des actionnaires privés. Elle aménage, construit ou gère un service public.", group: "acteurs", match: "SEM|SAEM|Sem", caseSensitive: true },
  { id: "spl", label: "SPL", full: "Société publique locale", plain: "Entreprise détenue à 100 % par des collectivités, qui travaille uniquement pour elles.", group: "acteurs", match: "SPL" },
  { id: "chu", label: "CHU", full: "Centre hospitalier universitaire", plain: "Grand hôpital public qui soigne, forme les médecins et fait de la recherche. Financé surtout par l'Assurance maladie.", group: "acteurs", match: "CHU|CHR" },
  { id: "ehpad", label: "EHPAD", full: "Établissement d'hébergement pour personnes âgées dépendantes", plain: "Maison de retraite médicalisée.", group: "acteurs", match: "EHPAD" },
  { id: "epic", label: "EPIC", full: "Établissement public à caractère industriel et commercial", plain: "Organisme public qui vend un service, comme une régie de transport ou un office de tourisme.", group: "acteurs", match: "EPIC" },
  { id: "gip", label: "GIP", full: "Groupement d'intérêt public", plain: "Structure qui réunit des organismes publics, et parfois privés, autour d'un projet commun.", group: "acteurs", match: "GIP" },
  { id: "ademe", label: "ADEME", full: "Agence de l'environnement et de la maîtrise de l'énergie", plain: "Agence de l'État qui finance la transition écologique : chaleur renouvelable, déchets, rénovation, mobilité.", group: "acteurs", match: "ADEME" },
  { id: "anct", label: "ANCT", full: "Agence nationale de la cohésion des territoires", plain: "Agence de l'État qui accompagne les territoires : Petites villes de demain, Action cœur de ville, France services.", group: "acteurs", match: "ANCT" },
  { id: "anru", label: "ANRU", full: "Agence nationale pour la rénovation urbaine", plain: "Agence de l'État qui finance la rénovation des quartiers prioritaires.", group: "acteurs", match: "ANRU|NPNRU" },
  { id: "cdc", label: "Banque des territoires", full: "Caisse des dépôts et consignations", plain: "Bras financier public, sous le contrôle du Parlement. Il prête aux collectivités et aux bailleurs sociaux et subventionne des études et des projets locaux.", group: "acteurs", match: "Banque des territoires|Caisse des d[ée]p[ôo]ts|CDC" },
  { id: "afd", label: "AFD", full: "Agence française de développement", plain: "Banque publique de la France pour l'aide aux pays en développement : elle donne ou prête de l'argent pour l'eau, la santé, l'éducation, le climat ou les routes.", group: "acteurs", match: "AFD" },
  { id: "proparco", label: "Proparco", full: "Filiale de l'AFD pour le secteur privé", plain: "Prête aux entreprises et aux banques des pays en développement.", group: "acteurs", match: "Proparco" },
  { id: "apd", label: "APD", full: "Aide publique au développement", plain: "Argent public qu'un pays riche consacre aux pays pauvres : dons, prêts à faible taux, contributions à l'ONU et aux banques de développement.", group: "acteurs", match: "APD|aide publique au d[ée]veloppement" },
  { id: "ugap", label: "UGAP", full: "Union des groupements d'achats publics", plain: "Centrale d'achat de l'État : les collectivités y achètent électricité, véhicules ou ordinateurs sans lancer leur propre appel d'offres.", group: "acteurs", match: "UGAP" },
  { id: "dreal", label: "DREAL", full: "Direction régionale de l'environnement, de l'aménagement et du logement", plain: "Service régional de l'État pour l'environnement, les routes nationales et le logement.", group: "acteurs", match: "DREAL|DDT|DDTM" },

  { id: "marche-public", label: "Marché public", plain: "Contrat par lequel un organisme public paie une entreprise pour des travaux, des fournitures ou des services. Au-delà de 40 000 € HT, il faut mettre plusieurs entreprises en concurrence.", group: "achats", match: "march[ée]s? publics?" },
  { id: "appel-offres", label: "Appel d'offres", plain: "Annonce par laquelle un acheteur public invite les entreprises à proposer un prix pour un projet. Elle prouve que le projet est lancé, mais ne donne pas toujours le montant final.", group: "achats", match: "appels? d'offres?" },
  { id: "boamp", label: "BOAMP", full: "Bulletin officiel des annonces des marchés publics", plain: "Journal officiel où l'État et les collectivités publient leurs appels d'offres et les résultats de leurs marchés. Ses annonces sont en données ouvertes depuis 2015.", group: "codes", match: "BOAMP" },
  { id: "cada", label: "CADA", full: "Commission d'accès aux documents administratifs", plain: "Autorité qui garantit le droit de chacun d'obtenir les documents d'une administration : contrats, factures, délibérations. On écrit d'abord à l'administration ; sans réponse sous un mois, on peut saisir la CADA gratuitement.", group: "acteurs", match: "CADA" },
  { id: "dir", label: "DIR", full: "Direction interdépartementale des routes", plain: "Service de l'État qui entretient et aménage les routes nationales et une partie des autoroutes non concédées. Ses travaux sont payés par le budget de l'État.", group: "acteurs", match: "DIR", caseSensitive: true },
  { id: "route-departementale", label: "Route départementale", plain: "Route numérotée D ou RD, gérée et payée par le Département : entretien, ponts, ronds-points hors agglomération.", group: "projets", match: "routes? d[ée]partementales?|RD ?\\d+" },
  { id: "route-nationale", label: "Route nationale", plain: "Route numérotée N ou RN, gérée et payée par l'État via les DIR.", group: "projets", match: "routes? nationales?|RN ?\\d+" },
  { id: "ht", label: "HT", full: "Hors taxes", plain: "Montant sans la TVA. Pour une collectivité, le coût réel est le montant TTC, environ 20 % de plus, dont une partie lui est remboursée par l'État (FCTVA).", group: "achats", match: "HT|hors taxes?", caseSensitive: true },
  { id: "ttc", label: "TTC", full: "Toutes taxes comprises", plain: "Montant avec la TVA, ce que paie vraiment l'acheteur.", group: "achats", match: "TTC" },
  { id: "tva", label: "TVA", full: "Taxe sur la valeur ajoutée", plain: "Impôt sur la consommation, en général 20 %. Les collectivités la paient sur leurs travaux, puis en récupèrent une partie avec le FCTVA.", group: "achats", match: "TVA" },
  { id: "accord-cadre", label: "Accord-cadre", plain: "Contrat qui fixe les prix pour plusieurs années, avec un montant maximum. L'acheteur commande ensuite au fil des besoins : le montant affiché est un plafond, pas une dépense certaine.", group: "achats", match: "accords?[- ]cadres?" },
  { id: "bons-de-commande", label: "Bons de commande", plain: "Marché où l'acheteur commande au fur et à mesure, dans la limite d'un montant maximum.", group: "achats", match: "bons? de commande" },
  { id: "marche-subsequent", label: "Marché subséquent", plain: "Commande passée dans le cadre d'un accord-cadre déjà signé.", group: "achats", match: "march[ée]s? subs[ée]quents?" },
  { id: "lot", label: "Lot", plain: "Un chantier est découpé en lots (gros œuvre, électricité, peinture…), chacun confié à une entreprise par un marché séparé. Le coût du chantier est la somme des lots : cherche le nom du projet pour les voir tous.", group: "achats", match: "lots?(?= ?n?[°o]? ?\\d)|lot unique" },
  { id: "moe", label: "Maîtrise d'œuvre", full: "MOE", plain: "L'architecte ou le bureau d'études qui conçoit le projet et surveille le chantier pour le compte de l'acheteur.", group: "achats", match: "ma[iî]trise d.(?:œ|oe)uvre|MOE" },
  { id: "moa", label: "Maîtrise d'ouvrage", full: "MOA", plain: "Celui qui commande et paie le projet : la commune, l'intercommunalité, le Département…", group: "achats", match: "ma[iî]trise d.ouvrage|MOA" },
  { id: "amo", label: "AMO", full: "Assistance à maîtrise d'ouvrage", plain: "Conseil extérieur qui aide l'acheteur à préparer et suivre un projet.", group: "achats", match: "AMO" },
  { id: "dsp", label: "DSP", full: "Délégation de service public", plain: "La collectivité confie la gestion d'un service (eau, piscine, transports) à une entreprise, qui se rémunère en partie sur les usagers.", group: "achats", match: "DSP|d[ée]l[ée]gation de service public" },
  { id: "mgp", label: "Marché global de performance", plain: "Un seul contrat pour concevoir, construire et exploiter un équipement, avec des objectifs chiffrés (énergie, qualité).", group: "achats", match: "march[ée] global de performance" },
  { id: "titulaire", label: "Titulaire", plain: "L'entreprise qui a remporté le marché et réalise le travail.", group: "achats", match: "titulaire" },
  { id: "notification", label: "Notification", plain: "Date à laquelle le marché est signé et envoyé à l'entreprise. Le chantier commence après, et le paiement s'étale souvent sur plusieurs années.", group: "achats", match: "notifi[ée]" },

  { id: "subvention", label: "Subvention", plain: "Aide versée à un projet porté par quelqu'un d'autre. Elle ne couvre en général qu'une partie du coût : le reste vient du porteur, d'autres financeurs ou d'un emprunt.", group: "argent", match: "subventions?" },
  { id: "dotation", label: "Dotation", plain: "Somme que l'État verse chaque année aux collectivités, sans projet précis pour la plupart. Elle vient des impôts nationaux.", group: "argent", match: "dotations?" },
  { id: "dgf", label: "DGF", full: "Dotation globale de fonctionnement", plain: "La principale dotation de l'État aux communes, calculée selon la population, la superficie et la richesse. Elle paie le fonctionnement courant.", group: "argent", match: "DGF" },
  { id: "detr", label: "DETR", full: "Dotation d'équipement des territoires ruraux", plain: "Aide de l'État aux investissements des communes rurales (écoles, mairies, voirie). Décidée par le préfet, elle n'est pas publiée en données ouvertes au niveau national.", group: "argent", match: "DETR" },
  { id: "dsil", label: "DSIL", full: "Dotation de soutien à l'investissement local", plain: "Aide de l'État aux grands projets des communes et intercommunalités (rénovation énergétique, mobilité, équipements).", group: "argent", match: "DSIL" },
  { id: "fctva", label: "FCTVA", full: "Fonds de compensation pour la TVA", plain: "L'État rembourse aux collectivités environ 16 % de leurs dépenses d'investissement TTC, pour compenser la TVA payée.", group: "argent", match: "FCTVA" },
  { id: "concours-etat", label: "Concours de l'État", plain: "Total de ce que l'État verse à la collectivité : dotations, compensations d'impôts supprimés, participations.", group: "argent", match: "concours de l.[ée]tat" },
  { id: "impots-locaux", label: "Impôts locaux", plain: "Taxe foncière payée par les propriétaires, taxe d'habitation sur les résidences secondaires, et d'autres taxes votées localement.", group: "argent", match: "imp[ôo]ts locaux" },
  { id: "fiscalite-reversee", label: "Fiscalité reversée", plain: "Impôts perçus par l'intercommunalité ou l'État puis reversés à la commune, ou l'inverse.", group: "argent", match: "fiscalit[ée] revers[ée]e" },
  { id: "fonctionnement", label: "Fonctionnement", plain: "Les dépenses de tous les jours : salaires, énergie, entretien, cantine, subventions aux associations.", group: "argent", match: "fonctionnement" },
  { id: "investissement", label: "Investissement", plain: "Les dépenses qui durent : construire, rénover, acheter du matériel, refaire une route.", group: "argent", match: "investissements?" },
  { id: "epargne-brute", label: "Épargne brute", plain: "Ce qui reste des recettes de fonctionnement une fois les dépenses courantes payées. C'est ce qui permet d'investir sans trop emprunter.", group: "argent", match: "[ée]pargne brute" },
  { id: "encours-dette", label: "Encours de dette", plain: "Ce que la collectivité doit encore rembourser aux banques au 31 décembre.", group: "argent", match: "encours de (?:la )?dette" },
  { id: "avance-remboursable", label: "Avance remboursable", plain: "Prêt à taux zéro accordé par une collectivité à une entreprise : il doit être remboursé, ce n'est pas un don.", group: "argent", match: "avances? remboursables?" },
  { id: "cofinancement", label: "Cofinancement", plain: "Plusieurs financeurs paient le même projet. Une subvention européenne de 30 % veut dire que 70 % viennent d'ailleurs.", group: "argent", match: "cofinanc[ée]e?s?|cofinancement" },

  { id: "fonds-vert", label: "Fonds vert", plain: "Fonds de l'État créé en 2023 pour la transition écologique des territoires : rénovation des écoles, éclairage, renaturation, recyclage des friches.", group: "fonds", match: "fonds vert" },
  { id: "feder", label: "FEDER", full: "Fonds européen de développement régional", plain: "Fonds de l'Union européenne pour l'économie, l'innovation, le numérique et la transition écologique des régions. Géré en France surtout par les Régions.", group: "fonds", match: "FEDER" },
  { id: "fse", label: "FSE+", full: "Fonds social européen plus", plain: "Fonds de l'Union européenne pour l'emploi, la formation et l'inclusion.", group: "fonds", match: "FSE\\+?" },
  { id: "ftj", label: "FTJ", full: "Fonds pour une transition juste", plain: "Fonds européen pour les territoires qui dépendent d'industries polluantes.", group: "fonds", match: "FTJ" },
  { id: "feader", label: "FEADER", full: "Fonds européen agricole pour le développement rural", plain: "Fonds européen pour l'agriculture et les campagnes, dont le programme LEADER.", group: "fonds", match: "FEADER" },
  { id: "leader", label: "LEADER", plain: "Programme européen pour les projets locaux des territoires ruraux, choisis par des élus et des acteurs du territoire.", group: "fonds", match: "LEADER" },
  { id: "interreg", label: "Interreg", plain: "Programme européen pour les projets entre régions de pays voisins.", group: "fonds", match: "interreg" },
  { id: "ue", label: "UE", full: "Union européenne", plain: "Son budget vient en grande partie des contributions des États membres : la France y verse environ 25 milliards d'euros par an et en reçoit une partie en retour.", group: "fonds", match: "UE", caseSensitive: true },
  { id: "cper", label: "CPER", full: "Contrat de plan État-Région", plain: "Programme de plusieurs années où l'État et la Région financent ensemble des routes, des trains, des universités.", group: "fonds", match: "CPER" },
  { id: "crte", label: "CRTE", full: "Contrat pour la réussite de la transition écologique", plain: "Contrat entre l'État et une intercommunalité qui liste les projets du territoire et leurs financements.", group: "fonds", match: "CRTE" },
  { id: "pvd", label: "Petites villes de demain", plain: "Programme de l'État pour revitaliser les petites villes qui jouent un rôle de centre pour leurs environs.", group: "fonds", match: "petites villes de demain|PVD" },
  { id: "acv", label: "Action cœur de ville", plain: "Programme de l'État pour redynamiser le centre des villes moyennes.", group: "fonds", match: "action c(?:œ|oe)ur de ville|ACV" },
  { id: "aap", label: "AAP", full: "Appel à projets", plain: "Un financeur met une enveloppe en concurrence : les porteurs de projets candidatent et les meilleurs sont retenus.", group: "fonds", match: "AAP|appels? [àa] projets" },
  { id: "ami", label: "AMI", full: "Appel à manifestation d'intérêt", plain: "Première étape avant un appel à projets, pour repérer les candidats.", group: "fonds", match: "AMI", caseSensitive: true },
  { id: "france-relance", label: "France Relance", plain: "Plan de l'État de 100 milliards d'euros lancé en 2020 après la crise sanitaire.", group: "fonds", match: "france relance|plan de relance" },
  { id: "france-2030", label: "France 2030", plain: "Plan d'investissement de l'État de 54 milliards d'euros pour l'industrie, l'énergie et l'innovation.", group: "fonds", match: "france 2030" },

  { id: "vrd", label: "VRD", full: "Voirie et réseaux divers", plain: "Travaux de routes, trottoirs, égouts, eau, électricité autour d'un chantier.", group: "projets", match: "VRD" },
  { id: "papi", label: "PAPI", full: "Programme d'actions de prévention des inondations", plain: "Plan de travaux et d'études contre les crues, financé par l'État et les collectivités.", group: "projets", match: "PAPI" },
  { id: "gemapi", label: "GEMAPI", full: "Gestion des milieux aquatiques et prévention des inondations", plain: "Mission des intercommunalités depuis 2018 : entretien des rivières et des digues. Elle peut être financée par une taxe locale.", group: "projets", match: "GEMAPI" },
  { id: "pcaet", label: "PCAET", full: "Plan climat-air-énergie territorial", plain: "Plan d'action climat obligatoire pour les intercommunalités de plus de 20 000 habitants.", group: "projets", match: "PCAET" },
  { id: "plu", label: "PLU", full: "Plan local d'urbanisme", plain: "Document qui fixe où et comment on peut construire. PLUi quand il est intercommunal.", group: "projets", match: "PLUi?|PLUI", caseSensitive: true },
  { id: "zfe", label: "ZFE", full: "Zone à faibles émissions", plain: "Zone où les véhicules les plus polluants sont interdits.", group: "projets", match: "ZFE" },
  { id: "irve", label: "IRVE", full: "Infrastructure de recharge pour véhicules électriques", plain: "Bornes de recharge.", group: "projets", match: "IRVE" },
  { id: "bhns", label: "BHNS", full: "Bus à haut niveau de service", plain: "Bus rapide sur voies réservées, avec la fréquence d'un tramway.", group: "projets", match: "BHNS|bus [àa] haut niveau de service" },
  { id: "rev", label: "REV", full: "Réseau express vélo", plain: "Pistes cyclables larges et continues entre communes.", group: "projets", match: "REV|r[ée]se?a?u? express v[ée]lo" },
  { id: "psla", label: "PSLA", full: "Pôle de santé libéral ambulatoire", plain: "Bâtiment où travaillent ensemble médecins et soignants, souvent construit par la collectivité pour attirer des médecins.", group: "projets", match: "PSLA|MSP" },
  { id: "qpv", label: "QPV", full: "Quartier prioritaire de la politique de la ville", plain: "Quartier aux revenus très bas, qui reçoit des aides spécifiques de l'État.", group: "projets", match: "QPV" },
  { id: "giratoire", label: "Giratoire", plain: "Le nom technique du rond-point.", group: "projets", match: "giratoires?" },
  { id: "friche", label: "Friche", plain: "Terrain ou bâtiment abandonné (usine, gare, commerce) qu'on réhabilite plutôt que de construire sur des champs.", group: "projets", match: "friches?" },
  { id: "renaturation", label: "Renaturation", plain: "Remettre de la terre, des arbres et de l'eau là où il y avait du béton ou du bitume.", group: "projets", match: "renatur\\w*" },
  { id: "monument-classe", label: "Monument classé ou inscrit", plain: "Bâtiment protégé par l'État pour son intérêt historique. Les travaux sont encadrés et l'État en paie une partie.", group: "projets", match: "monument (?:historique |class[ée]|inscrit)" },

  { id: "siren", label: "SIREN", plain: "Numéro à 9 chiffres qui identifie une entreprise ou un organisme public.", group: "codes", match: "SIREN" },
  { id: "siret", label: "SIRET", plain: "Numéro à 14 chiffres qui identifie un établissement précis : le SIREN suivi de 5 chiffres.", group: "codes", match: "SIRET" },
  { id: "insee", label: "Code INSEE", plain: "Code à 5 chiffres de chaque commune, différent du code postal.", group: "codes", match: "INSEE|code commune" },
  { id: "cpv", label: "CPV", full: "Vocabulaire commun pour les marchés publics", plain: "Code européen qui dit ce qu'on achète : 45 pour les travaux, 45233 pour les routes, 71 pour l'architecture et l'ingénierie…", group: "codes", match: "CPV" },
  { id: "decp", label: "DECP", full: "Données essentielles de la commande publique", plain: "Fichier officiel où chaque acheteur public doit publier ses marchés de plus de 40 000 € : objet, montant, entreprise retenue.", group: "codes", match: "DECP" },
  { id: "ofgl", label: "OFGL", full: "Observatoire des finances et de la gestion publique locales", plain: "Organisme public qui publie les comptes de toutes les collectivités, à partir des données du Trésor public.", group: "codes", match: "OFGL" },
  { id: "dgfip", label: "DGFiP", full: "Direction générale des finances publiques", plain: "L'administration des impôts et du Trésor public. Elle tient les comptes des collectivités.", group: "codes", match: "DGFI?P|DGFiP", caseSensitive: true },
  { id: "kohesio", label: "Kohesio", plain: "Site officiel de la Commission européenne qui liste les projets financés par les fonds européens.", group: "codes", match: "kohesio" },
];

export const TERM_BY_ID = new Map(TERMS.map((t) => [t.id, t]));

const WORD = /[\p{L}\p{N}]/u;

const compiled = TERMS.map((t) => ({
  term: t,
  re: new RegExp(`(?:${t.match})`, t.caseSensitive || !/[a-zàâçéèêîôœû]/.test(t.match.replace(/\\./g, "")) ? "gu" : "giu"),
}));

const isWordAt = (text: string, i: number) => i >= 0 && i < text.length && WORD.test(text[i]);

export interface Segment {
  text: string;
  term?: Term;
}

export function annotate(text: string, only?: Set<string>): Segment[] {
  const hits: { start: number; end: number; term: Term }[] = [];
  for (const { term, re } of compiled) {
    if (only && !only.has(term.id)) continue;
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) {
      const end = m.index + m[0].length;
      if (m[0] && !isWordAt(text, m.index - 1) && !isWordAt(text, end)) hits.push({ start: m.index, end, term });
    }
  }
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Segment[] = [];
  let pos = 0;
  const used = new Set<string>();
  for (const h of hits) {
    if (h.start < pos || used.has(h.term.id)) continue;
    if (h.start > pos) out.push({ text: text.slice(pos, h.start) });
    out.push({ text: text.slice(h.start, h.end), term: h.term });
    used.add(h.term.id);
    pos = h.end;
  }
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}
