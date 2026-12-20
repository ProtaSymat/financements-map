import type { CategoryKey, Funding } from "../types";
import { CATEGORY_KEYS } from "./categories";
import { fold } from "./format";

export interface Theme {
  id: string;
  label: string;
  meaning: string;
  query: string;
  re: RegExp;
}

export const THEMES: Theme[] = [
  {
    id: "inondation",
    label: "Inondations et crues",
    meaning: "Digues, bassins de rétention, entretien des rivières, gestion des eaux de pluie : le territoire se protège contre les crues ou le ruissellement.",
    query: "inondation, crue, digue, ruissellement, eaux pluviales, gemapi, papi, bassin de retention, submersion",
    re: /inondation|\bcrues?\b|digue|submersion|ruissellement|eaux pluviales|gemapi|\bpapi\b|bassins? de (retention|stockage)|zone d.expansion|cours d.eau|riviere/,
  },
  {
    id: "secheresse",
    label: "Sécheresse et ressource en eau",
    meaning: "Nouveaux forages, réservoirs, interconnexions de réseaux, lutte contre les fuites : la ressource en eau devient un enjeu.",
    query: "secheresse, ressource en eau, eau potable, forage, reservoir, interconnexion, fuites",
    re: /secheresse|ressource en eau|eau potable|forage|reservoir|chateau d.eau|interconnexion|recherche de fuites|reutilisation des eaux|economies? d.eau|retenue/,
  },
  {
    id: "incendie",
    label: "Incendies et feux de forêt",
    meaning: "Bornes et citernes incendie, débroussaillement, pistes forestières, équipement des pompiers : le risque de feu est pris en compte.",
    query: "incendie, feux de foret, debroussaillement, citerne, defense exterieure",
    re: /incendie|feux? de foret|debroussaill|defense exterieure|\bdeci\b|citernes?|pompiers|\bsdis\b|piste dfci|\bdfci\b/,
  },
  {
    id: "chaleur",
    label: "Fortes chaleurs et îlots de fraîcheur",
    meaning: "Cours d'école végétalisées, arbres, désimperméabilisation, ombrage : la ville se prépare aux canicules.",
    query: "ilot de chaleur, fraicheur, canicule, vegetalisation, desimpermeabilisation, renaturation, cour oasis",
    re: /ilots? de (chaleur|fraicheur)|fraicheur|canicule|vegetalis|desimpermeabilis|renatur|ombrage|cours? oasis|plantation d.arbres/,
  },
  {
    id: "littoral",
    label: "Érosion et littoral",
    meaning: "Rechargement des plages, protection des dunes, recul des bâtiments : le trait de côte bouge.",
    query: "erosion, trait de cote, littoral, dune, submersion marine",
    re: /erosion|trait de cote|littoral|dunes?|submersion marine|rechargement de plage|ganivelle/,
  },
  {
    id: "terrain",
    label: "Glissements de terrain et chutes de blocs",
    meaning: "Confortement de talus, filets, purges de falaise, cavités : des sols instables sont surveillés ou réparés.",
    query: "glissement, eboulement, confortement, falaise, enrochement, cavite, chute de blocs",
    re: /glissement|eboulement|confortement|falaise|enrochement|cavites?|chutes? de blocs|mouvement de terrain|retrait.gonflement|soutenement/,
  },
  {
    id: "energie",
    label: "Économies d'énergie",
    meaning: "Isolation, chaufferies, éclairage LED, panneaux solaires : les factures d'énergie et le climat pèsent sur les choix.",
    query: "renovation energetique, isolation, chaufferie, led, photovoltaique, reseau de chaleur",
    re: /renovation energetique|isolation|chaufferie|\bled\b|photovolta|reseau de chaleur|pompe a chaleur|geotherm|sobriete|biomasse/,
  },
  {
    id: "sante",
    label: "Accès aux soins",
    meaning: "Maisons de santé, centres médicaux, cabinets : la commune cherche à attirer ou garder des médecins.",
    query: "maison de sante, centre de sante, medical, psla, msp",
    re: /maison (de sante|medicale)|centre (de sante|medical)|pole de sante|\bpsla\b|\bmsp\b|cabinet medical/,
  },
];

export interface Series {
  years: number[];
  amounts: number[];
  counts: number[];
}

function seriesOf(items: Funding[], years: number[]): Series {
  const index = new Map(years.map((y, i) => [y, i]));
  const amounts = years.map(() => 0);
  const counts = years.map(() => 0);
  for (const f of items) {
    const i = f.year !== null ? index.get(f.year) : undefined;
    if (i === undefined) continue;
    amounts[i] += f.amount;
    counts[i]++;
  }
  return { years, amounts, counts };
}

export interface CategoryTrend {
  category: CategoryKey;
  series: Series;
  total: number;
  recentShare: number;
  earlierShare: number;
}

export interface ThemeTrend {
  theme: Theme;
  series: Series;
  total: number;
  count: number;
  recentAmount: number;
  first: number | null;
  top: Funding[];
}

export interface Trends {
  years: number[];
  recentFrom: number;
  categories: CategoryTrend[];
  themes: ThemeTrend[];
  ongoing: Funding[];
  latest: Funding[];
}

export const RECENT_YEARS = 3;

export function trendsOf(items: Funding[], now = new Date().getFullYear()): Trends | null {
  const dated = items.filter((f) => f.year !== null && f.year <= now + 1);
  if (dated.length === 0) return null;
  const all = dated.map((f) => f.year!);
  const min = Math.max(Math.min(...all), now - 15);
  const max = Math.max(...all);
  const years: number[] = [];
  for (let y = min; y <= max; y++) years.push(y);
  const recentFrom = max - RECENT_YEARS + 1;
  const inWindow = dated.filter((f) => f.year! >= min);
  const recentTotal = inWindow.filter((f) => f.year! >= recentFrom).reduce((s, f) => s + f.amount, 0);
  const earlierTotal = inWindow.filter((f) => f.year! < recentFrom).reduce((s, f) => s + f.amount, 0);

  const categories = CATEGORY_KEYS.map((category) => {
    const list = inWindow.filter((f) => f.category === category);
    const recent = list.filter((f) => f.year! >= recentFrom).reduce((s, f) => s + f.amount, 0);
    const earlier = list.filter((f) => f.year! < recentFrom).reduce((s, f) => s + f.amount, 0);
    return {
      category,
      series: seriesOf(list, years),
      total: recent + earlier,
      recentShare: recentTotal > 0 ? recent / recentTotal : 0,
      earlierShare: earlierTotal > 0 ? earlier / earlierTotal : 0,
    };
  }).filter((c) => c.total > 0);

  const text = new Map(inWindow.map((f) => [f, fold(`${f.title} ${f.summary ?? ""} ${f.scheme ?? ""}`)]));
  const themes = THEMES.map((theme) => {
    const list = inWindow.filter((f) => theme.re.test(text.get(f)!));
    return {
      theme,
      series: seriesOf(list, years),
      total: list.reduce((s, f) => s + f.amount, 0),
      count: list.length,
      recentAmount: list.filter((f) => f.year! >= recentFrom).reduce((s, f) => s + f.amount, 0),
      first: list.length ? Math.min(...list.map((f) => f.year!)) : null,
      top: [...list].sort((a, b) => b.amount - a.amount).slice(0, 3),
    };
  })
    .filter((t) => t.count > 0)
    .sort((a, b) => b.total - a.total);

  const ongoing = items.filter((f) => f.endYear !== undefined && f.endYear >= now).sort((a, b) => b.amount - a.amount).slice(0, 5);
  const latest = items.filter((f) => f.date && f.year !== null && f.year >= now - 1).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).slice(0, 5);
  return { years, recentFrom, categories, themes, ongoing, latest };
}

export function shift(c: CategoryTrend): "up" | "down" | "flat" {
  const diff = c.recentShare - c.earlierShare;
  if (c.earlierShare === 0 && c.recentShare > 0.02) return "up";
  if (diff > 0.04 && c.recentShare > c.earlierShare * 1.3) return "up";
  if (diff < -0.04 && c.recentShare < c.earlierShare * 0.75) return "down";
  return "flat";
}
