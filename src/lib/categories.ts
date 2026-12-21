import type { CategoryKey, SourceKey } from "../types";

export interface CategoryDef {
  label: string;
  color: string;
  icon: string[];
}

export const CATEGORIES: Record<CategoryKey, CategoryDef> = {
  mobilite: {
    label: "Routes et mobilité",
    color: "#e2620f",
    icon: ["M5 16 7 9.5A2 2 0 0 1 8.9 8h6.2A2 2 0 0 1 17 9.5L19 16", "M4 16h16v3H4z", "M7.5 19v1.5M16.5 19v1.5"],
  },
  energie: {
    label: "Énergie et climat",
    color: "#b8860b",
    icon: ["M13 3 5 13.5h6L10 21l8-10.5h-6Z"],
  },
  nature: {
    label: "Nature, eau et déchets",
    color: "#29913e",
    icon: ["M12 21v-7", "M12 14c-4.5 0-7-3-7-8 5 0 7 2.5 7 8Z", "M12 14c0-4 2.5-6.5 7-6.5 0 4-2.5 6.5-7 6.5Z"],
  },
  risques: {
    label: "Risques naturels",
    color: "#11869c",
    icon: ["M12 3 2.5 20h19Z", "M12 9.5v5", "M12 17.2v.1"],
  },
  batiments: {
    label: "Bâtiments et équipements",
    color: "#2366c8",
    icon: ["M3 21h18", "M5 21V10l7-5 7 5v11", "M9.5 21v-6h5v6"],
  },
  amenagement: {
    label: "Aménagement et logement",
    color: "#7646c9",
    icon: ["M4 20V9l5-3 5 3v11", "M14 20v-7l3-2 3 2v7", "M3 20h18", "M7.5 12h3M7.5 15.5h3"],
  },
  economie: {
    label: "Économie et numérique",
    color: "#b82e8a",
    icon: ["M4 19V5", "M4 19h16", "M8 15l3.5-4 3 2.5L19 8"],
  },
  social: {
    label: "Social, santé, éducation, culture",
    color: "#d9264a",
    icon: ["M12 20s-7.5-4.5-7.5-10A4 4 0 0 1 12 7.5 4 4 0 0 1 19.5 10C19.5 15.5 12 20 12 20Z"],
  },
  services: {
    label: "Services et fonctionnement",
    color: "#61708a",
    icon: ["M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z", "M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"],
  },
};

export const CATEGORY_KEYS = Object.keys(CATEGORIES) as CategoryKey[];

export interface SourceDef {
  label: string;
  kind: string;
  description: string;
  url: string;
}

export const SOURCES: Record<SourceKey, SourceDef> = {
  fondsvert: {
    label: "Fonds vert",
    kind: "Subvention de l'État",
    description: "Projets de transition écologique subventionnés par l'État depuis 2023, rattachés à la commune du projet.",
    url: "https://www.data.gouv.fr/fr/datasets/fonds-vert-liste-des-projets-subventionnes/",
  },
  ademe: {
    label: "ADEME",
    kind: "Aide de l'ADEME",
    description: "Aides engagées par l'ADEME depuis 2021, placées à l'adresse du bénéficiaire.",
    url: "https://data.ademe.fr/datasets/les-aides-financieres-de-l'ademe",
  },
  marches: {
    label: "Marchés publics",
    kind: "Marché public",
    description: "Marchés passés depuis 2019 par les communes, intercommunalités, syndicats, hôpitaux, offices HLM et régies de la zone, ainsi que ceux du Département et de la Région qui citent une commune de la zone. Montant hors taxes, placés à la commune citée ou au siège de l'acheteur.",
    url: "https://data.economie.gouv.fr/explore/dataset/decp-2022-marches-valides/",
  },
  annonces: {
    label: "Annonces légales",
    kind: "Marché public attribué",
    description: "Résultats de marchés publiés au BOAMP depuis 2015 par tout acheteur public (État, Département, Région, bailleurs sociaux, établissements publics) dont l'objet cite une commune de la zone. Montant hors taxes de l'attribution, sans les marchés déjà présents dans les données essentielles.",
    url: "https://boamp-datadila.opendatasoft.com/explore/dataset/boamp/",
  },
  subventions: {
    label: "Région et Banque des territoires",
    kind: "Subvention",
    description: "Subventions de la Région (Bretagne, Normandie, Occitanie, Pays de la Loire, Centre-Val de Loire) et de la Banque des territoires, rattachées à la commune du projet ou à celle citée dans son intitulé.",
    url: "https://www.data.gouv.fr/fr/datasets/subventions-du-conseil-regional/",
  },
  collectivites: {
    label: "Subventions des collectivités",
    kind: "Subvention",
    description: "Subventions publiées au format national par les villes, intercommunalités, départements, régions et organismes publics qui couvrent la zone (Lyon, Marseille, Toulouse, Grand Est, Île-de-France, Finistère, Morbihan, Côtes-d'Armor, agences de l'eau…). Seules les collectivités qui publient leurs subventions apparaissent : les autres ne les mettent pas en ligne.",
    url: "https://schema.data.gouv.fr/scdl/subventions/",
  },
  culture: {
    label: "Patrimoine et culture",
    kind: "Subvention du ministère de la Culture",
    description: "Subventions du ministère de la Culture depuis 2019 : restauration de monuments, musées, salles de spectacle, mais aussi aide au fonctionnement des lieux et des associations culturelles. Rattachées à la commune du monument ou du bénéficiaire.",
    url: "https://www.data.gouv.fr/fr/datasets/donnees-essentielles-des-conventions-de-subvention-5/",
  },
  relance: {
    label: "Plans de relance et France 2030",
    kind: "Programme de l'État",
    description: "Plan de relance 2020 (rénovation énergétique des bâtiments de l'État, projets industriels aidés, transformation numérique des collectivités), plan de relance 2009 (routes, voies ferrées, établissements pour personnes âgées) démonstrateurs de ville durable de France 2030 et lauréats du Fonds friches en Île-de-France et dans les Bouches-du-Rhône. Quand l'État n'a pas publié le montant, le projet apparaît avec la mention « montant non publié ».",
    url: "https://www.data.gouv.fr/fr/organizations/france-relance/",
  },
  agences: {
    label: "Agences de l'État",
    kind: "Aide d'une agence de l'État",
    description: "Équipements sportifs et clubs aidés par le CNDS en 2015 (devenu l'Agence nationale du sport), opérations de rénovation de l'habitat de l'Anah, projets aidés par l'agence de l'eau publiés par la Métropole de Lyon. Les autres agences de l'eau et l'Agence nationale du sport ne publient leurs aides qu'en PDF.",
    url: "https://www.data.gouv.fr/fr/datasets/subventions-allouees-en-2015-par-le-centre-national-pour-le-developpement-du-sport-cnds/",
  },
  dotations: {
    label: "Dotations de l'État (DETR, DSIL)",
    kind: "Dotation de l'État",
    description: "Subventions de l'État aux communes et intercommunalités pour leurs investissements : écoles, voiries, ronds-points, salles communales. Chaque préfecture publie sa liste ; elles sont relevées automatiquement sur les sites des préfectures, tableurs et PDF compris.",
    url: "https://www.collectivites-locales.gouv.fr/finances-locales/dotation-dequipement-des-territoires-ruraux-detr",
  },
  associations: {
    label: "État aux associations",
    kind: "Subvention de l'État",
    description: "Subventions des ministères aux associations, publiées en annexe du budget de l'État (années 2011 à 2016, 2018 et 2023). Rattachées à la commune du siège de l'association.",
    url: "https://data.economie.gouv.fr/explore/?q=effort+financier+de+l%27%C3%A9tat+en+faveur+des+associations",
  },
  europe: {
    label: "Fonds européens",
    kind: "Cofinancement européen",
    description: "Projets cofinancés par l'Union européenne (FEDER, FSE+, FTJ) depuis 2014, montant de la part européenne.",
    url: "https://kohesio.ec.europa.eu/fr/",
  },
};

export const SOURCE_KEYS = Object.keys(SOURCES) as SourceKey[];
