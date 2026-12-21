import type { Commune, Funding } from "../types";
import { classifyText } from "../lib/classify";
import { fold, tidyTitle } from "../lib/format";
import { communeFinder } from "../lib/locate";
import { departmentOf } from "./boamp";
import { dataUrl, getJson } from "./http";
import { allRows, num, pointOf, rowsWhere, str, titleCase } from "./tabular";

const BUILDINGS = "c8c69ede-3ecf-42f8-81c6-b72759be00fa";
const INDUSTRY = "74e3474f-c954-43c8-814d-d1efa49f08fd";
const DIGITAL = "6679887d-f970-4050-94b1-a0ada4a3bcff";
const CITY = "https://opendata.caissedesdepots.fr/api/explore/v2.1/catalog/datasets/liste-des-laureats/exports/json";
const PAGES = {
  buildings: "https://www.data.gouv.fr/fr/datasets/plan-de-relance-projets-retenus-pour-la-renovation-energetiques-des-batiments-de-letat/",
  industry: "https://www.data.gouv.fr/fr/datasets/plan-de-relance-projets-industriels-liste-geolocalisation-et-description-synthetique-des-projets/",
  digital: "https://www.data.gouv.fr/fr/datasets/france-relance-donnees-relatives-aux-laureats-des-appels-a-projet-et-guichets-du-volet-transformation-numerique-de-letat-et-des-territoires/",
  city: "https://www.data.gouv.fr/fr/datasets/liste-des-laureats-demonstrateurs-ville-durable-france-2030/",
  y2009: "https://www.data.gouv.fr/fr/datasets/plan-de-relance-2009-liste-des-projets-d-infrastructure-et-d-equipement-civil/",
};

const base = (id: string, commune: Commune, url: string): Pick<Funding, "id" | "source" | "communeCode" | "place" | "position" | "precision" | "url"> => ({
  id: `relance:${id}`,
  source: "relance",
  communeCode: commune.code,
  place: commune.nom,
  position: commune.position,
  precision: "commune",
  url,
});

async function buildings(communes: Commune[]): Promise<Funding[]> {
  const byCode = new Map(communes.map((c) => [c.code, c]));
  const rows = await rowsWhere(BUILDINGS, "Code Officiel Commune", [...byCode.keys()]);
  return rows.flatMap((row) => {
    const commune = byCode.get(str(row["Code Officiel Commune"]));
    if (!commune) return [];
    const works = str(row["Nature des travaux"]).split(/\n+/).map((s) => s.trim()).filter(Boolean);
    const service = str(row["Service occupant"]);
    const ministry = str(row["\ufeffMinistère"] ?? row["Ministère"]);
    return [{
      ...base(`batiment:${str(row.__id)}`, commune, PAGES.buildings),
      category: "batiments",
      title: `Rénovation énergétique d'un bâtiment de l'État${service && service !== "Autres services ministériels" ? ` : ${service}` : ""}`,
      summary: works.join(", "),
      amount: 0,
      amountUnknown: true,
      year: 2021,
      beneficiary: ministry || "État",
      scheme: "France Relance",
    } satisfies Funding];
  });
}

async function industry(communes: Commune[]): Promise<Funding[]> {
  const departments = [...new Set(communes.map((c) => departmentOf(c.code)))];
  const finder = communeFinder(communes);
  const rows = await rowsWhere(INDUSTRY, "CODE_DEPARTEMENT", departments);
  return rows.flatMap((row) => {
    const commune = finder.find(str(row.NOM_COMMUNE));
    if (!commune) return [];
    const point = pointOf(row.COORDONNEES_GPS);
    const company = titleCase(str(row.ENTREPRISE));
    const measure = str(row.MESURE_LIGHT) || str(row.MESURE);
    const text = str(row.DESCRIPTION_PROJET);
    return [{
      ...base(`industrie:${str(row.SIREN) || str(row.__id)}:${fold(measure)}`, commune, PAGES.industry),
      ...(point ? { position: point, precision: "exact" as const } : {}),
      category: classifyText(`${measure} ${text}`) ?? "economie",
      title: `${measure || "Projet industriel"} : ${company}`,
      summary: text || undefined,
      amount: 0,
      amountUnknown: true,
      year: parseInt(str(row["MISE À JOUR "] ?? row["MISE À JOUR"]).slice(0, 4), 10) || 2021,
      beneficiary: company,
      scheme: `France Relance, ${str(row.VOLET_RELANCE) || "industrie"}`,
    } satisfies Funding];
  });
}

async function digital(communes: Commune[]): Promise<Funding[]> {
  const departments = [...new Set(communes.map((c) => departmentOf(c.code)))];
  const finder = communeFinder(communes);
  const pages = await Promise.all(departments.map((d) => allRows(DIGITAL, `${encodeURIComponent("Département")}__contains=${encodeURIComponent(`(${d})`)}`).catch(() => [])));
  return pages.flat().flatMap((row) => {
    const operator = str(row["Direction ou opérateur"]);
    const commune = finder.find(operator.replace(/\[.*?\]/g, " ")) ?? finder.find(operator);
    const amount = num(row["Montant accordé"]);
    if (!commune || !(amount > 0)) return [];
    const date = str(row["Date de décision"]).slice(0, 10);
    const title = tidyTitle(str(row["Titre du projet"])) || "Projet numérique";
    return [{
      ...base(`numerique:${str(row.__id)}`, commune, PAGES.digital),
      category: "economie",
      title,
      summary: str(row["Descriptif"]).replace(/_x000D_/g, " ").slice(0, 400) || undefined,
      amount,
      year: parseInt(date.slice(0, 4), 10) || 2021,
      date: date || undefined,
      beneficiary: titleCase(operator.replace(/\s*\[.*$/, "")),
      scheme: `France Relance, ${str(row["Libellé dispositif"]) || "transformation numérique"}`,
    } satisfies Funding];
  });
}

interface CityRow {
  insee_com: string;
  nom_projet: string;
  porteur_projet: string;
  descriptif_du_projet: string | null;
  programmation: string | null;
  centroid: { lon: number; lat: number } | null;
  montant_engage_subvention_incubation: number | null;
  montant_engage_subvention_realisation: number | null;
  avancement: string | null;
}

async function city(communes: Commune[]): Promise<Funding[]> {
  const byCode = new Map(communes.map((c) => [c.code, c]));
  const where = `insee_com in (${[...byCode.keys()].map((c) => `"${c}"`).join(",")})`;
  const rows = await getJson<CityRow[]>(`${CITY}?where=${encodeURIComponent(where)}`);
  return rows.flatMap((row) => {
    const commune = byCode.get(row.insee_com);
    if (!commune) return [];
    const amount = (row.montant_engage_subvention_incubation ?? 0) + (row.montant_engage_subvention_realisation ?? 0);
    return [{
      ...base(`ville-durable:${row.insee_com}:${fold(row.nom_projet)}`, commune, PAGES.city),
      ...(row.centroid ? { position: { lat: row.centroid.lat, lng: row.centroid.lon }, precision: "exact" as const } : {}),
      category: "amenagement",
      title: `Démonstrateur de ville durable : ${row.nom_projet}`,
      summary: [row.descriptif_du_projet, row.programmation].filter(Boolean).join(" ") || undefined,
      amount,
      amountUnknown: amount > 0 ? undefined : true,
      year: 2023,
      beneficiary: titleCase(row.porteur_projet) || commune.nom,
      scheme: "France 2030",
    } satisfies Funding];
  });
}

type Row2009 = [string, string, string, number];

async function relance2009(communes: Commune[]): Promise<Funding[]> {
  const departments = new Set(communes.map((c) => departmentOf(c.code)));
  const finder = communeFinder(communes);
  const rows = await getJson<Row2009[]>(dataUrl("relance2009.json"));
  return rows.flatMap(([dept, label, operation, amount], i) => {
    if (!departments.has(dept)) return [];
    const commune = finder.find(operation);
    if (!commune) return [];
    return [{
      ...base(`2009:${i}`, commune, PAGES.y2009),
      precision: "cited",
      category: classifyText(`${label} ${operation}`) ?? (/rout|ferro|portu|VN/i.test(label) ? "mobilite" : "batiments"),
      title: tidyTitle(operation),
      amount,
      year: 2009,
      beneficiary: "État",
      scheme: `Plan de relance 2009, ${label}`,
    } satisfies Funding];
  });
}

type FricheRow = [number, number, string, string, string, number | null, number | null, number | null, string, string];

async function friches(communes: Commune[]): Promise<Funding[]> {
  const rows = await getJson<FricheRow[]>(dataUrl("friches.json")).catch(() => [] as FricheRow[]);
  if (rows.length === 0) return [];
  const byCode = new Map(communes.map((c) => [c.code, c]));
  const near = (lat: number, lng: number) => {
    let best: Commune | undefined;
    let dist = Infinity;
    for (const c of communes) {
      const d = Math.hypot(c.position.lat - lat, (c.position.lng - lng) * Math.cos((lat * Math.PI) / 180));
      if (d < dist) [best, dist] = [c, d];
    }
    return dist < 0.03 ? best : undefined;
  };
  return rows.flatMap(([lat, lng, code, title, who, amount, cost, year, label, page], i) => {
    const commune = (code && byCode.get(code)) || (!code ? near(lat, lng) : undefined);
    if (!commune) return [];
    const f: Funding = {
      id: `relance:friche:${label}:${i}`,
      source: "relance",
      category: "amenagement",
      title: tidyTitle(title),
      amount: amount ?? 0,
      amountUnknown: amount === null || undefined,
      totalCost: cost ?? undefined,
      year,
      beneficiary: who || commune.nom,
      scheme: `Fonds friches, ${label}`,
      communeCode: commune.code,
      place: commune.nom,
      position: { lat, lng },
      precision: "exact",
      url: page,
    };
    return [f];
  });
}

export async function loadRelance(communes: Commune[]): Promise<Funding[]> {
  const results = await Promise.allSettled([buildings(communes), industry(communes), digital(communes), city(communes), relance2009(communes), friches(communes)]);
  const ok = results.filter((r): r is PromiseFulfilledResult<Funding[]> => r.status === "fulfilled");
  if (ok.length === 0) throw new Error("Plans de relance indisponibles");
  return ok.flatMap((r) => r.value);
}
