import type { Commune, Funding } from "../types";
import { classifyText } from "../lib/classify";
import { tidyTitle } from "../lib/format";
import { departmentOf } from "./boamp";
import { dataUrl, getJson } from "./http";

type Row = [string, string, string, string, number, number | null, number | null, string, string];

export async function loadDotations(communes: Commune[]): Promise<Funding[]> {
  const index = await getJson<{ deps: string[] }>(dataUrl("dotations/index.json")).catch(() => null);
  if (!index) return [];
  const available = new Set(index.deps);
  const byCode = new Map(communes.map((c) => [c.code, c]));
  const seats = new Map<string, Commune>();
  for (const c of [...communes].sort((a, b) => (b.population ?? 0) - (a.population ?? 0))) if (c.epci && !seats.has(c.epci)) seats.set(c.epci, c);
  const deps = [...new Set(communes.map((c) => departmentOf(c.code)))].filter((d) => available.has(d));
  const files = await Promise.all(deps.map((d) => getJson<Row[]>(dataUrl(`dotations/${d}.json`))));
  const out: Funding[] = [];
  files.flat().forEach(([code, epci, who, what, amount, cost, year, dotation, url], i) => {
    const commune = code ? byCode.get(code) : epci ? seats.get(epci) : undefined;
    if (!commune) return;
    const title = tidyTitle(what) || `Investissement de ${who}`;
    out.push({
      id: `dotations:${code || epci}:${Math.round(amount)}:${year ?? ""}:${i}`,
      source: "dotations",
      category: classifyText(`${what} ${who}`) ?? "batiments",
      title,
      amount,
      totalCost: cost ?? undefined,
      year,
      beneficiary: who,
      scheme: dotation === "DETR ou DSIL" ? "DETR ou DSIL" : `${dotation}`,
      communeCode: commune.code,
      place: commune.nom,
      position: commune.position,
      precision: code ? "commune" : "buyer",
      url,
    });
  });
  return out;
}
