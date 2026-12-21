import type { Commune, Funding } from "../types";
import { classifyText } from "../lib/classify";
import { fold, tidyTitle } from "../lib/format";
import { communeFinder } from "../lib/locate";
import { dataUrl, getJson, mapLimit } from "./http";

export interface Funder {
  siren: string;
  name: string;
  level: "commune" | "epci" | "departement" | "region" | "national";
  code?: string;
  members?: string[];
  rows: number;
  from: string | null;
  to: string | null;
  page: string | null;
}

type Row = [string, string, number, string];

const BASE = dataUrl("subventions/");
const OPERATING = /^(forfait|dotation annuelle|fonctionnement|subvention de fonctionnement|bourse|aide individuelle)|subvention (annuelle )?de fonctionnement|fonctionnement (general|annuel)|\bdgf\b/;
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : s);
const departmentOf = (code: string) => (code.startsWith("97") ? code.slice(0, 3) : code.slice(0, 2));

export const funderIndex = () => getJson<Funder[]>(`${BASE}index.json`);

export function fundersFor(index: Funder[], communes: Commune[]): Funder[] {
  const codes = new Set(communes.map((c) => c.code));
  const epcis = new Set(communes.map((c) => c.epci).filter(Boolean));
  const departments = new Set(communes.map((c) => departmentOf(c.code)));
  const regions = new Set(communes.map((c) => c.region).filter(Boolean));
  return index.filter((f) => {
    switch (f.level) {
      case "commune":
        return !!f.code && codes.has(f.code);
      case "epci":
        return epcis.has(f.siren) || (f.members ?? []).some((m) => codes.has(m));
      case "departement":
        return !!f.code && departments.has(f.code);
      case "region":
        return !!f.code && regions.has(f.code);
      case "national":
        return true;
    }
  });
}

function home(f: Funder, communes: Commune[]): Commune | null {
  if (f.level === "commune") return communes.find((c) => c.code === f.code) ?? null;
  if (f.level === "epci" && communes.length > 0 && communes.every((c) => c.epci === f.siren || (f.members ?? []).includes(c.code))) return communes.length === 1 ? communes[0] : null;
  return null;
}

export async function loadCollectivites(communes: Commune[]): Promise<Funding[]> {
  const funders = fundersFor(await funderIndex(), communes);
  const finder = communeFinder(communes);
  const lists = await mapLimit(funders, 4, async (f) => {
    const rows = await getJson<Row[]>(`${BASE}${f.siren}.json`).catch(() => [] as Row[]);
    const fallback = home(f, communes);
    const out: Funding[] = [];
    rows.forEach(([title, beneficiary, amount, date], i) => {
      const cited = finder.find(`${title} ${beneficiary}`);
      const commune = cited ?? fallback;
      if (!commune) return;
      const who = titleCase(beneficiary);
      const clean = tidyTitle(title) || (who ? `Subvention à ${who}` : "Subvention");
      out.push({
        id: `collectivites:${f.siren}:${i}`,
        source: "collectivites",
        category: classifyText(`${clean} ${beneficiary}`) ?? "services",
        title: clean,
        amount,
        year: parseInt(date.slice(0, 4), 10) || null,
        date: date.length === 10 ? date : undefined,
        beneficiary: who || commune.nom,
        scheme: titleCase(f.name),
        communeCode: commune.code,
        place: commune.nom,
        position: commune.position,
        precision: cited ? "cited" : "commune",
        operating: OPERATING.test(fold(clean)) || undefined,
        url: f.page ?? undefined,
      });
    });
    return out;
  });
  return lists.flat();
}
