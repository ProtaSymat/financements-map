export interface Indicator {
  agg: string;
  label: string;
}

export const INDICATORS: Indicator[] = [
  { agg: "Dépenses d'équipement", label: "Investissements : travaux et équipements" },
  { agg: "Dépenses totales", label: "Dépenses totales" },
  { agg: "Frais de personnel", label: "Salaires des agents" },
  { agg: "Impôts locaux", label: "Impôts locaux perçus" },
  { agg: "Concours de l'Etat", label: "Versements de l'État" },
  { agg: "Encours de dette", label: "Dette restant à rembourser" },
];

export const INCOME: [string, string][] = [
  ["Impôts et taxes", "Impôts locaux et autres taxes"],
  ["Concours de l'Etat", "Dotations et concours de l'État"],
  ["Subventions reçues et participations", "Subventions et participations reçues"],
  ["Ventes de biens et services", "Ventes de services : cantine, crèche, piscine…"],
  ["Autres recettes de fonctionnement", "Autres recettes courantes"],
  ["FCTVA", "Remboursement de TVA par l'État (FCTVA)"],
  ["Autres dotations et subventions", "Subventions reçues pour investir"],
  ["Autres recettes d'investissement", "Autres recettes d'investissement"],
  ["Emprunts hors GAD", "Emprunts nouveaux"],
];

export const SPENDING: [string, string][] = [
  ["Frais de personnel", "Salaires des agents"],
  ["Achats et charges externes", "Achats, énergie, entretien, prestations"],
  ["Dépenses d'intervention", "Aides aux associations, CCAS et contributions"],
  ["Charges financières", "Intérêts de la dette"],
  ["Autres dépenses de fonctionnement", "Autres dépenses courantes"],
  ["Dépenses d'équipement", "Investissements : travaux, bâtiments, voirie, matériel"],
  ["Subventions d'équipement versées", "Aides à l'investissement d'autres organismes"],
  ["Remboursements d'emprunts hors GAD", "Remboursement du capital de la dette"],
  ["Autres dépenses d'investissement", "Autres dépenses d'investissement"],
];

export const PEERS: [string, string][] = [
  ["Dépenses totales", "Dépenses totales"],
  ["Dépenses d'équipement", "Investissements"],
  ["Frais de personnel", "Salaires"],
  ["Impôts locaux", "Impôts locaux"],
  ["Encours de dette", "Dette"],
];

export const TRANCHES: Record<string, string> = {
  "0": "moins de 100 habitants",
  "1": "100 à 199 habitants",
  "2": "200 à 499 habitants",
  "3": "500 à 1 999 habitants",
  "4": "2 000 à 3 499 habitants",
  "5": "3 500 à 4 999 habitants",
  "6": "5 000 à 9 999 habitants",
  "7": "10 000 à 19 999 habitants",
  "8": "20 000 à 49 999 habitants",
  "9": "50 000 à 99 999 habitants",
  "10": "100 000 habitants et plus",
};

export function compare(value: number, average: number): string {
  if (average <= 0) return "";
  const ratio = value / average;
  if (ratio >= 1.95) return `${(Math.round(ratio * 10) / 10).toLocaleString("fr-FR")} fois la moyenne`;
  if (ratio >= 1.1) return `${Math.round((ratio - 1) * 100)} % de plus que la moyenne`;
  if (ratio <= 0.9) return `${Math.round((1 - ratio) * 100)} % de moins que la moyenne`;
  return "proche de la moyenne";
}
