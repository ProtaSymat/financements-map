import type { CategoryKey } from "../types";
import { fold } from "./format";

const RULES: [CategoryKey, RegExp][] = [
  ["services", /informatique|logiciel|telephoni|licences?\b|reprographie|photocop|videoprotection|videosurveillance/],
  ["risques", /inondation|\bpapi\b|digue|gemapi|incendie|feux de foret|\brisques?\b|trait de cote|erosion|cyclon|submersion|seisme|sismique|ruissellement|crue/],
  ["mobilite", /giratoire|rond[- ]?point|voirie|chaussee|\broutes?\b|routier|trottoir|cyclable|\bvelos?\b|stationnement|parking|carrefour|\bponts?\b|ouvrage d'art|transport|\bbus\b|tramway|\bgare\b|ferroviaire|\btrains?\b|covoiturage|mobilite|signalisation|enrobe|\bzfe\b|recharge|\birve\b|vehicule|aeroport|port de|deplacement|pole d.echanges|intermodal/],
  ["energie", /energ|thermique|isolation|chaufferie|chauffage|reseau de chaleur|chaleur|photovolta|solaire|biomasse|geotherm|eclairage|luminaire|methani|hydrogene|electricite|\bgaz\b|climat|carbone|\bges\b|pcaet|sobriete|decarbon|bas carbone/],
  ["amenagement", /friche|recyclage foncier|logement|habitat|urbanisme|\bplui?\b|plan local|centre[- ]bourg|centre[- ]ville|revitalisation|requalification|amenagement urbain|espaces? publics?|cimetiere|lotissement|foncier|ingenierie|maires batisseurs/],
  ["nature", /renatur|biodivers|eau potable|assainissement|epuration|eaux usees|eaux pluviales|riviere|cours d'eau|zone humide|espaces? verts?|arbres?|plantation|vegetal|dechet|recyclage|\btri\b|compost|nettoiement|proprete|foret|haies?|jardin|littoral|\bmer\b|agricul|alimentation durable|\beau\b|environnement|nature/],
  ["social", /sante|medic|hopital|ehpad|creche|petite enfance|jeunesse|social|solidar|insertion|handicap|education|formation|cantine|restauration (scolaire|collective)|repas|culture|culturel|musee|spectacle|periscolaire|seniors?|accessibilite|sanitaire|inclusion|emploi des jeunes|vaccin/],
  ["batiments", /ecole|groupe scolaire|college|lycee|gymnase|salle (des fetes|polyvalente|de sport|communale)|batiment|mairie|equipement sportif|stade|piscine|mediatheque|bibliotheque|toiture|menuiserie|construction|rehabilitation|extension|eglise|patrimoine|locaux/],
  ["economie", /entreprise|\bpme\b|industri|commerce|artisan|tourisme|touristique|numerique|fibre|tres haut debit|recherche|innovation|\bemploi\b|economi|start-?up|attractivite|zone d'activite|competitivite|avance remboursable|tresorerie|impulsion|investissement productif|centre de vacances|village de vacances|hebergement|camping|restaurant|thermoludique|station de ski|remontees mecaniques/],
  ["services", /assurance|nettoyage|entretien des locaux|fourniture|informatique|logiciel|telephonie|maintenance|impression|conseil|audit|prestation|location/],
];

export function classifyText(text: string): CategoryKey | null {
  const t = fold(text);
  for (const [key, re] of RULES) if (re.test(t)) return key;
  return null;
}

const FONDS_VERT: [RegExp, CategoryKey][] = [
  [/luminaire|eclairage|renovation (energetique|batiment)|pcaet/, "energie"],
  [/renaturation|biodiversite|biodechet|plan eau|mer et littoral/, "nature"],
  [/friche|recyclage foncier|maires batisseurs|ingenierie/, "amenagement"],
  [/incendie|inondation|papi|trait de cote|cyclon|montagne/, "risques"],
  [/mobilite|cyclable|covoiturage|zfe/, "mobilite"],
  [/industrie/, "economie"],
];

export function fondsVertCategory(scheme: string, title: string): CategoryKey {
  const s = fold(scheme);
  for (const [re, key] of FONDS_VERT) if (re.test(s)) return key;
  return classifyText(title) ?? "nature";
}

const CPV: [string, CategoryKey, boolean][] = [
  ["45233", "mobilite", true],
  ["45234", "mobilite", true],
  ["45221", "mobilite", true],
  ["45246", "risques", true],
  ["45240", "nature", true],
  ["45247", "nature", true],
  ["45252", "nature", true],
  ["45232", "nature", false],
  ["45321", "energie", true],
  ["453161", "energie", true],
  ["45331", "energie", false],
  ["45261", "batiments", true],
  ["45112", "amenagement", false],
  ["4511", "amenagement", false],
  ["45", "batiments", false],
  ["77", "nature", true],
  ["90", "nature", true],
  ["03", "nature", true],
  ["16", "nature", true],
  ["09", "energie", true],
  ["65", "energie", true],
  ["76", "energie", true],
  ["3168", "energie", true],
  ["3152", "energie", true],
  ["34", "mobilite", true],
  ["60", "mobilite", true],
  ["63", "mobilite", false],
  ["5011", "mobilite", true],
  ["55", "social", true],
  ["80", "social", true],
  ["85", "social", true],
  ["92", "social", true],
  ["33", "social", true],
  ["37", "social", false],
  ["15", "social", false],
  ["70", "amenagement", true],
  ["71", "amenagement", false],
  ["73", "economie", true],
  ["64", "services", true],
  ["66", "services", true],
  ["75", "services", true],
  ["22", "services", true],
  ["18", "services", true],
  ["30", "services", false],
  ["32", "services", false],
  ["48", "services", false],
  ["72", "services", false],
  ["79", "services", false],
  ["98", "services", false],
  ["50", "services", false],
  ["39", "services", false],
  ["44", "batiments", false],
];

export function cpvCategory(cpv: string): { category: CategoryKey; confident: boolean } | null {
  const code = cpv.replace(/\D/g, "");
  let best: [string, CategoryKey, boolean] | null = null;
  for (const rule of CPV) if (code.startsWith(rule[0]) && (!best || rule[0].length > best[0].length)) best = rule;
  return best ? { category: best[1], confident: best[2] } : null;
}

export function contractCategory(title: string, cpv: string): CategoryKey {
  const fromCpv = cpvCategory(cpv);
  if (fromCpv?.confident) return fromCpv.category;
  return classifyText(title) ?? fromCpv?.category ?? "services";
}

const OBJECTIVES: Record<string, CategoryKey> = {
  TO01: "economie",
  TO02: "economie",
  TO03: "economie",
  TO04: "energie",
  TO05: "risques",
  TO06: "nature",
  TO07: "mobilite",
  TO08: "economie",
  TO09: "social",
  TO10: "social",
  TO11: "services",
  TO12: "services",
  TO13: "services",
  PO01: "economie",
  PO02: "energie",
  PO03: "mobilite",
  PO04: "social",
  PO05: "amenagement",
  PO06: "economie",
  PO07: "services",
  PO08: "services",
};

export const OBJECTIVE_LABELS: Record<string, string> = {
  TO01: "Recherche et innovation",
  TO02: "Numérique",
  TO03: "Compétitivité des PME",
  TO04: "Économie bas carbone",
  TO05: "Adaptation au climat et risques",
  TO06: "Environnement et ressources",
  TO07: "Transports et réseaux",
  TO08: "Emploi",
  TO09: "Inclusion sociale",
  TO10: "Éducation et formation",
  TO11: "Administration publique",
  TO12: "Assistance technique",
  TO13: "Assistance technique",
  PO01: "Europe plus intelligente",
  PO02: "Europe plus verte",
  PO03: "Europe plus connectée",
  PO04: "Europe plus sociale",
  PO05: "Europe plus proche des citoyens",
  PO06: "Transition juste",
  PO07: "Assistance technique",
  PO08: "Assistance technique",
};

export function europeCategory(objectives: string[], title: string): CategoryKey {
  const fromText = classifyText(title);
  if (fromText && fromText !== "services") return fromText;
  for (const o of objectives) if (OBJECTIVES[o]) return OBJECTIVES[o];
  return fromText ?? "economie";
}

export function ademeCategory(title: string): CategoryKey {
  const c = classifyText(title);
  return c && c !== "services" ? c : "energie";
}
