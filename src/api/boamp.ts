import type { Commune, Funding } from "../types";
import { contractCategory } from "../lib/classify";
import { fold, tidyTitle } from "../lib/format";
import { communeFinder } from "../lib/locate";
import { chunks, getJson, mapLimit } from "./http";

export const BOAMP = "https://boamp-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/boamp";
const MAX_AMOUNT = 300_000_000;
const NAMES_PER_QUERY = 12;
const IDS_PER_QUERY = 40;

export interface Notice {
  idweb: string;
  objet?: string;
  nomacheteur?: string;
  titulaire?: string | string[];
  dateparution?: string;
  nature?: string;
  nature_libelle?: string;
  descripteur_libelle?: string | string[];
  url_avis?: string;
}

interface Details {
  idweb: string;
  donnees?: string | object;
}

const num = (s: string) => {
  const n = parseFloat(s.replace(/[\s\u00a0]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

const amounts = (text: string, key: string) =>
  [...text.matchAll(new RegExp(`"${key}"\\s*:\\s*(?:\\{[^}]*?"#text"\\s*:\\s*)?"?([\\d\\s.,]+)"?`, "g"))].map((m) => num(m[1])).filter((v) => v > 0);

export function amountOf(donnees: string | object | undefined): { amount: number; ceiling: boolean } | null {
  if (!donnees) return null;
  const text = typeof donnees === "string" ? donnees : JSON.stringify(donnees);
  const total = amounts(text, "cbc:TotalAmount")[0];
  if (total) return { amount: total, ceiling: false };
  const payable = [...new Set(amounts(text, "cbc:PayableAmount"))];
  if (payable.length) return { amount: payable.reduce((s, v) => s + v, 0), ceiling: false };
  const first = amounts(text, "MONTANT")[0] ?? amounts(text, "VALEUR_TOTALE")[0] ?? amounts(text, "VALEUR")[0];
  if (first) return { amount: first, ceiling: false };
  const max = amounts(text, "efbc:OverallMaximumFrameworkContractsAmount")[0] ?? amounts(text, "cbc:MaximumValueAmount")[0];
  if (max) return { amount: max, ceiling: true };
  return null;
}

const list = (v: string | string[] | undefined) => {
  if (!v) return "";
  if (Array.isArray(v)) return v.join(", ");
  const m = v.match(/^\[(.*)\]$/);
  return m ? m[1].replace(/'/g, "").trim() : v;
};

const searchable = (c: Commune) => fold(c.nom).replace(/[^a-z]/g, "").length >= 4;
const quote = (s: string) => s.replace(/"/g, "");

export function noticeQuery(names: string[], departments: string[], extra = ""): string {
  const byName = names.map((n) => `search(objet,"${quote(n)}")`).join(" or ");
  const byDep = departments.map((d) => `code_departement="${d}"`).join(" or ");
  const where = [`(${byName})`, byDep ? `(${byDep})` : "", extra].filter(Boolean).join(" and ");
  const select = "idweb,objet,nomacheteur,titulaire,dateparution,nature,nature_libelle,descripteur_libelle,url_avis";
  return `${BOAMP}/exports/json?select=${select}&where=${encodeURIComponent(where)}&order_by=dateparution%20desc`;
}

export const departmentOf = (code: string) => (code.startsWith("97") ? code.slice(0, 3) : code.slice(0, 2));

const titleKey = (t: string) => fold(t).replace(/[^a-z0-9]+/g, " ").trim().slice(0, 48);

export async function loadBoamp(communes: Commune[], contracts: Promise<Funding[]>): Promise<Funding[]> {
  const finder = communeFinder(communes);
  const departments = [...new Set(communes.map((c) => departmentOf(c.code)))];
  const names = [...new Set(communes.filter(searchable).map((c) => c.nom))];
  if (names.length === 0) return [];
  const pages = await mapLimit(chunks(names, NAMES_PER_QUERY), 3, (group) => getJson<Notice[]>(noticeQuery(group, departments, '(nature="ATTRIBUTION" or nature="APPEL_OFFRE")')));
  const notices = new Map<string, { n: Notice; commune: Commune }>();
  for (const n of pages.flat()) {
    const commune = finder.find(n.objet ?? "");
    if (commune && !notices.has(n.idweb)) notices.set(n.idweb, { n, commune });
  }
  if (notices.size === 0) return [];

  const awards = [...notices.values()].filter(({ n }) => n.nature === "ATTRIBUTION").map(({ n }) => n.idweb);
  const details = await mapLimit(chunks(awards, IDS_PER_QUERY), 3, (ids) =>
    getJson<Details[]>(`${BOAMP}/exports/json?select=idweb,donnees&where=${encodeURIComponent(`idweb in (${ids.map((i) => `"${i}"`).join(",")})`)}`),
  );
  const values = new Map(details.flat().map((d) => [d.idweb, amountOf(d.donnees)]));
  const known = await contracts.catch(() => [] as Funding[]);
  const takenAmount = new Set(known.map((f) => `${Math.round(f.amount)}:${f.year}`));
  const takenTitle = new Set(known.map((f) => titleKey(f.title)));

  const rank = (f: Funding) => (f.amountUnknown ? 0 : 2) + (f.scheme === "Appel d'offres" ? 0 : 1);
  const best = new Map<string, Funding>();
  for (const { n, commune } of notices.values()) {
    const award = n.nature === "ATTRIBUTION";
    const value = award ? values.get(n.idweb) ?? null : null;
    if (value && value.amount > MAX_AMOUNT) continue;
    const title = tidyTitle(n.objet ?? "");
    const tkey = titleKey(title);
    if (takenTitle.has(tkey)) continue;
    const year = n.dateparution ? parseInt(n.dateparution.slice(0, 4), 10) : null;
    if (value && year !== null) {
      const rounded = Math.round(value.amount);
      if (takenAmount.has(`${rounded}:${year}`) || takenAmount.has(`${rounded}:${year - 1}`)) continue;
    }
    const f: Funding = {
      id: `annonces:${n.idweb}`,
      source: "annonces",
      category: contractCategory(title, ""),
      title: title || "Marché sans objet renseigné",
      amount: value?.amount ?? 0,
      amountUnknown: !value || undefined,
      year,
      date: n.dateparution,
      beneficiary: n.nomacheteur && !/^sans objet$/i.test(n.nomacheteur.trim()) ? n.nomacheteur : "Acheteur public non nommé",
      contractor: list(n.titulaire) || undefined,
      scheme: !award ? "Appel d'offres" : value?.ceiling ? "Plafond de l'accord-cadre" : "Résultat de marché",
      communeCode: commune.code,
      place: commune.nom,
      position: commune.position,
      precision: "cited",
      url: n.url_avis,
    };
    const key = `${fold(n.nomacheteur ?? "")}:${tkey}`;
    const prev = best.get(key);
    if (!prev || rank(f) > rank(prev)) best.set(key, f);
  }
  return [...best.values()];
}
