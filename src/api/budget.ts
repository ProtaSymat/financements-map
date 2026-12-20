import type { Commune } from "../types";
import { getJson, mapLimit } from "./http";

const OFGL = "https://data.ofgl.fr/api/explore/v2.1/catalog/datasets";

export const BUDGET_PAGE = "https://data.ofgl.fr/explore/dataset/ofgl-base-communes/";

export interface Line {
  amount: number;
  perHab: number;
}

export interface CommuneBudget {
  code: string;
  tranche: string | null;
  years: number[];
  byYear: Map<number, Map<string, Line>>;
  population: Map<number, number>;
}

interface Row {
  exer: string;
  agregat: string;
  montant: number | null;
  euros_par_habitant: number | null;
  ptot?: number | null;
  tranche_population?: string | null;
}

const url = (dataset: string, select: string, where: string, groupBy?: string) =>
  `${OFGL}/${dataset}/exports/json?select=${encodeURIComponent(select)}&where=${encodeURIComponent(where)}${groupBy ? `&group_by=${encodeURIComponent(groupBy)}` : ""}`;

const quote = (s: string) => `"${s.replace(/"/g, '\\"')}"`;

export async function loadCommuneBudget(code: string): Promise<CommuneBudget> {
  const rows = await getJson<Row[]>(url("ofgl-base-communes", "exer,agregat,montant,euros_par_habitant,ptot,tranche_population", `com_code=${quote(code)} and type_de_budget="Budget principal"`));
  const byYear = new Map<number, Map<string, Line>>();
  const population = new Map<number, number>();
  let tranche: string | null = null;
  for (const r of rows) {
    const year = parseInt(r.exer.slice(0, 4), 10);
    if (!byYear.has(year)) byYear.set(year, new Map());
    byYear.get(year)!.set(r.agregat, { amount: r.montant ?? 0, perHab: r.euros_par_habitant ?? 0 });
    if (r.ptot) population.set(year, r.ptot);
    if (r.tranche_population) tranche = r.tranche_population;
  }
  return { code, tranche, years: [...byYear.keys()].sort((a, b) => a - b), byYear, population };
}

export async function loadPeers(tranche: string, year: number, agregats: string[]): Promise<Map<string, number>> {
  const rows = await getJson<{ agregat: string; m: number; p: number }[]>(
    url(
      "ofgl-base-communes",
      "agregat,sum(montant) as m,sum(ptot) as p",
      `tranche_population=${quote(tranche)} and year(exer)=${year} and type_de_budget="Budget principal" and agregat in (${agregats.map(quote).join(",")})`,
      "agregat",
    ),
  );
  return new Map(rows.filter((r) => r.p > 0).map((r) => [r.agregat, r.m / r.p]));
}

export interface Level {
  key: "commune" | "epci" | "departement" | "region";
  name: string;
  total: number | null;
  equipment: number | null;
}

const LEVEL_AGGREGATES = `agregat in ("Dépenses totales","Dépenses d'équipement")`;

async function levelRows(dataset: string, where: string, nameField: string): Promise<{ name: string; total: number | null; equipment: number | null }> {
  const rows = await getJson<(Row & Record<string, unknown>)[]>(url(dataset, `agregat,euros_par_habitant,${nameField}`, `${where} and ${LEVEL_AGGREGATES}`)).catch(() => []);
  const pick = (a: string) => rows.filter((r) => r.agregat === a).reduce<number | null>((s, r) => (s ?? 0) + (r.euros_par_habitant ?? 0), null);
  const name = rows.map((r) => r[nameField]).find((v) => typeof v === "string") as string | undefined;
  return { name: name ?? "", total: pick("Dépenses totales"), equipment: pick("Dépenses d'équipement") };
}

export async function loadLevels(commune: Commune, budget: CommuneBudget | null, year: number): Promise<Level[]> {
  const dep = commune.code.startsWith("97") ? commune.code.slice(0, 3) : commune.code.slice(0, 2);
  const line = (a: string) => budget?.byYear.get(year)?.get(a)?.perHab ?? null;
  const [epci, departement, region] = await Promise.all([
    commune.epci ? levelRows("ofgl-base-gfp", `epci_code=${quote(commune.epci)} and year(exer)=${year} and type_de_budget="Budget principal"`, "epci_name") : null,
    levelRows("ofgl-base-departements-consolidee", `dep_code=${quote(dep)} and year(exer)=${year}`, "dep_name"),
    commune.region ? levelRows("ofgl-base-regions", `reg_code=${quote(commune.region)} and year(exer)=${year} and type_de_budget="Budget principal"`, "reg_name") : null,
  ]);
  const out: Level[] = [{ key: "commune", name: commune.nom, total: line("Dépenses totales"), equipment: line("Dépenses d'équipement") }];
  if (epci && epci.total !== null) out.push({ key: "epci", ...epci });
  if (departement.total !== null) out.push({ key: "departement", ...departement });
  if (region && region.total !== null) out.push({ key: "region", ...region });
  return out;
}

export async function loadChoropleth(codes: string[], agregat: string, year: number | "cumul"): Promise<Map<string, number>> {
  const groups: string[][] = [];
  for (let i = 0; i < codes.length; i += 80) groups.push(codes.slice(i, i + 80));
  const out = new Map<string, number>();
  await mapLimit(groups, 2, async (group) => {
    const yearClause = year === "cumul" ? "" : ` and year(exer)=${year}`;
    const rows = await getJson<(Row & { com_code: string })[]>(
      url("ofgl-base-communes", "com_code,exer,montant,euros_par_habitant,ptot", `com_code in (${group.map(quote).join(",")}) and type_de_budget="Budget principal" and agregat=${quote(agregat)}${yearClause}`),
    );
    if (year !== "cumul") {
      for (const r of rows) out.set(r.com_code, r.euros_par_habitant ?? 0);
      return;
    }
    const sums = new Map<string, { m: number; last: number; pop: number }>();
    for (const r of rows) {
      const y = parseInt(r.exer.slice(0, 4), 10);
      const s = sums.get(r.com_code) ?? { m: 0, last: 0, pop: 0 };
      s.m += r.montant ?? 0;
      if (y > s.last && r.ptot) {
        s.last = y;
        s.pop = r.ptot;
      }
      sums.set(r.com_code, s);
    }
    for (const [code, s] of sums) if (s.pop > 0) out.set(code, s.m / s.pop);
  });
  return out;
}

export interface Outline {
  code: string;
  rings: [number, number][][][];
}

interface RawContour {
  code: string;
  contour?: { type: "Polygon" | "MultiPolygon"; coordinates: number[][][] | number[][][][] };
}

export async function loadOutlines(codes: string[]): Promise<Outline[]> {
  const raws = await mapLimit(codes, 6, (code) => getJson<RawContour>(`https://geo.api.gouv.fr/communes/${code}?fields=code,contour`).catch(() => null));
  return raws.flatMap((r) => {
    if (!r?.contour) return [];
    const polys = (r.contour.type === "Polygon" ? [r.contour.coordinates] : r.contour.coordinates) as number[][][][];
    return [{ code: r.code, rings: polys.map((poly) => poly.map((ring) => ring.map(([lng, lat]) => [lat, lng] as [number, number]))) }];
  });
}
