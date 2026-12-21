import { dataUrl, getJson } from "./http";

export interface Country {
  code: string;
  name: string;
  polygons: number[][][][];
}

export interface AidProject {
  id: string;
  title: string;
  text: string;
  country: string;
  countryName: string;
  sector: string;
  detail: string;
  kind: string;
  amount: number;
  total: number;
  with: string[] | null;
  year: number | null;
  end: string | null;
  status: string;
  beneficiary: string | null;
}

export interface Monde {
  countries: Country[];
  projects: AidProject[];
  source: string;
  names: Map<string, string>;
  totals: Map<string, { amount: number; count: number }>;
}

export const MULTI = "XX";

export async function loadMonde(): Promise<Monde> {
  const [countries, afd] = await Promise.all([getJson<Country[]>(dataUrl("monde/pays.json")), getJson<{ source: string; projects: AidProject[] }>(dataUrl("monde/afd.json"))]);
  const names = new Map(countries.map((c) => [c.code, c.name]));
  const totals = new Map<string, { amount: number; count: number }>();
  for (const p of afd.projects) {
    if (!names.has(p.country) && p.country !== MULTI) names.set(p.country, p.countryName || p.country);
    const t = totals.get(p.country) ?? { amount: 0, count: 0 };
    t.amount += p.amount;
    t.count += 1;
    totals.set(p.country, t);
  }
  names.set(MULTI, "Plusieurs pays");
  names.set("FR", "France");
  return { countries, projects: afd.projects, source: afd.source, names, totals };
}

export const isLoan = (p: AidProject) => /pr[eê]t/i.test(p.kind);

const KINDS: Record<string, string> = { subvention: "Don", pret: "Prêt", "fonds delegues ue": "Fonds européens confiés à l'AFD" };

export function kindLabel(p: AidProject): string {
  const parts = p.kind
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean)
    .map((k) => KINDS[k.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()] ?? k);
  return [...new Set(parts)].join(" et ") || "Don";
}
