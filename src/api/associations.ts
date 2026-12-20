import type { Commune, Funding } from "../types";
import { classifyText } from "../lib/classify";
import { fold, tidyTitle } from "../lib/format";
import { communeFinder } from "../lib/locate";
import { chunks, getJson, mapLimit } from "./http";

const ODS = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets";
const PAGE = "https://data.economie.gouv.fr/explore/?q=effort+financier+de+l%27%C3%A9tat+en+faveur+des+associations";

type Locate = { kind: "code"; field: string } | { kind: "split"; dep: string; com: string; numeric?: boolean } | { kind: "ville"; dep: string; ville: string };

interface Annex {
  dataset: string;
  year: number;
  amount: string;
  name: string;
  objet?: string;
  locate: Locate;
}

const ANNEXES: Annex[] = [
  { dataset: "plf25-donnees-de-l-annexe-jaune-effort-financier-de-l-etat-en-faveur-des-associations", year: 2023, amount: "montant", name: "denomination", objet: "objet_2023", locate: { kind: "code", field: "cog_code" } },
  { dataset: "projet-de-loi-de-finances-pour-2020-plf-2020-donnees-de-lannexe-jaune-effort-fin", year: 2018, amount: "montant", name: "denomination", objet: "objet", locate: { kind: "split", dep: "cog_code_departement_ou_pays", com: "cog_code_commune_ou_pays" } },
  { dataset: "projet-de-loi-de-finances-pour-2018-plf-2018-donnees-de-lannexe-jaune-effort-fin", year: 2016, amount: "montant", name: "denomination", objet: "objet", locate: { kind: "split", dep: "cog_code_departement", com: "cog_code_commune", numeric: true } },
  { dataset: "projet-de-loi-de-finances-pour-2017-plf-2017-jaune-effort-financier-de-letat-en-", year: 2015, amount: "subvention_2015", name: "association", locate: { kind: "ville", dep: "departement", ville: "ville" } },
  { dataset: "plf-2016-jaune-effort-financier-de-letat-en-faveur-des-associations-", year: 2014, amount: "2014", name: "association", objet: "objet", locate: { kind: "ville", dep: "departement", ville: "ville" } },
  { dataset: "plf-2015-jaune-effort-financier-de-letat-en-faveur-des-associations-", year: 2013, amount: "subvention_2013", name: "association", objet: "objet", locate: { kind: "ville", dep: "departement", ville: "ville" } },
  { dataset: "plf-2014-jaune-donnees-associations-subventionnees-2012", year: 2012, amount: "subvention_2012", name: "association", objet: "objet", locate: { kind: "ville", dep: "departement", ville: "ville" } },
  { dataset: "plf2013-jaune-donnees-associations-subventionnees", year: 2011, amount: "subvention_2011_en_euros", name: "association", objet: "objet_de_la_subvention", locate: { kind: "ville", dep: "departement", ville: "ville" } },
];

type Row = Record<string, string | number | null | undefined>;

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const quote = (s: string) => `"${s.replace(/"/g, '\\"')}"`;
const departmentOf = (code: string) => (code.startsWith("97") ? code.slice(0, 3) : code.slice(0, 2));
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : s);

function exportUrl(a: Annex, where: string): string {
  const fields = [a.amount, a.name, a.objet, ...(a.locate.kind === "code" ? [a.locate.field] : a.locate.kind === "split" ? [a.locate.dep, a.locate.com] : [a.locate.dep, a.locate.ville])].filter(Boolean);
  const select = fields.map((f) => (/^\d/.test(f!) ? `\`${f}\`` : f)).join(",");
  return `${ODS}/${a.dataset}/exports/json?select=${encodeURIComponent(select)}&where=${encodeURIComponent(where)}`;
}

function jobsFor(a: Annex, codes: string[], departments: string[]): string[] {
  const loc = a.locate;
  if (loc.kind === "code") return chunks(codes, 80).map((group) => exportUrl(a, `${loc.field} in (${group.map(quote).join(",")})`));
  return departments.map((d) => exportUrl(a, loc.kind === "split" && loc.numeric ? (/^\d+$/.test(d) ? `${loc.dep}=${parseInt(d, 10)}` : `${loc.dep}=${quote(d)}`) : `${loc.dep}=${quote(d)}`));
}

export async function loadAssociations(communes: Commune[]): Promise<Funding[]> {
  const byCode = new Map(communes.map((c) => [c.code, c]));
  const departments = Array.from(new Set(communes.map((c) => departmentOf(c.code))));
  const finders = new Map(departments.map((d) => [d, communeFinder(communes.filter((c) => departmentOf(c.code) === d))]));
  const jobs = ANNEXES.flatMap((annex) => jobsFor(annex, [...byCode.keys()], departments).map((url) => ({ annex, url })));
  let failures = 0;
  const pages = await mapLimit(jobs, 3, ({ annex, url }) =>
    getJson<Row[]>(url)
      .then((rows) => ({ annex, rows }))
      .catch(() => {
        failures++;
        return { annex, rows: [] as Row[] };
      }),
  );
  if (jobs.length > 0 && failures === jobs.length) throw new Error("Annexes budgétaires indisponibles");
  const out: Funding[] = [];
  const seen = new Map<string, Funding>();
  for (const { annex, rows } of pages) {
    const loc = annex.locate;
    for (const row of rows) {
      let commune: Commune | undefined | null;
      if (loc.kind === "code") commune = byCode.get(str(row[loc.field]));
      else if (loc.kind === "split") {
        const dep = str(row[loc.dep]).padStart(2, "0");
        commune = byCode.get(`${dep}${str(row[loc.com]).padStart(dep.length === 3 ? 2 : 3, "0")}`);
      } else {
        const dep = str(row[loc.dep]).padStart(2, "0");
        const ville = str(row[loc.ville]);
        const hit = finders.get(dep)?.find(ville);
        commune = hit && fold(hit.nom).replace(/[^a-z]/g, "") === fold(ville).replace(/^(st)(?=[a-z])/, "saint").replace(/[^a-z]/g, "") ? hit : hit && fold(ville).includes(fold(hit.nom).slice(0, 6)) ? hit : null;
      }
      const amount = Number(row[annex.amount]);
      if (!commune || !(amount > 0)) continue;
      const name = titleCase(str(row[annex.name]).replace(/\s+/g, " "));
      const objet = annex.objet ? tidyTitle(str(row[annex.objet])) : "";
      const key = `${annex.year}:${commune.code}:${fold(name)}:${fold(objet)}`;
      const prev = seen.get(key);
      if (prev) {
        prev.amount += amount;
        continue;
      }
      const f: Funding = {
        id: `associations:${key}`,
        source: "associations",
        category: classifyText(`${objet} ${name}`) ?? "social",
        title: objet ? `${objet} : ${name}` : `Subvention de l'État à ${name}`,
        amount,
        year: annex.year,
        beneficiary: name,
        scheme: "État, ministères",
        communeCode: commune.code,
        place: commune.nom,
        position: commune.position,
        precision: "commune",
        operating: true,
        url: PAGE,
      };
      seen.set(key, f);
      out.push(f);
    }
  }
  return out;
}
