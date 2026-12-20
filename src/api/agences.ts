import type { Commune, Funding } from "../types";
import { classifyText } from "../lib/classify";
import { fold, tidyTitle } from "../lib/format";
import { communeFinder } from "../lib/locate";
import { departmentOf } from "./boamp";
import { allRows, num, pointOf, rowsWhere, str, titleCase } from "./tabular";

const SPORT_EQUIP = "5495bf49-8682-4341-9103-3ddee93e7c41";
const SPORT_CLUBS = "b4cdee52-5763-47ad-b813-a45bd05e65a6";
const ANAH = "127e8bb8-ffa8-477e-ad5b-6e3459d672f8";
const EAU_LYON = "60c1ebe1-ffa1-4c94-8011-c82305869d67";
const PAGES = {
  sport: "https://www.data.gouv.fr/fr/datasets/subventions-allouees-en-2015-par-le-centre-national-pour-le-developpement-du-sport-cnds/",
  anah: "https://www.data.gouv.fr/fr/datasets/liste-des-communes-couvertes-par-une-operation-programmee/",
  eau: "https://www.data.gouv.fr/fr/datasets/projets-subventionnes-par-lagence-de-leau/",
};
const PROGRAMMES: Record<string, string> = {
  OPAH: "Opération programmée d'amélioration de l'habitat",
  "OPAH-RU": "Opération de rénovation de l'habitat en centre ancien",
  "OPAH-CB": "Opération pour les copropriétés en difficulté",
  "OPAH-RR": "Opération de rénovation de l'habitat rural",
  PIG: "Programme d'intérêt général pour le logement",
  POPAC: "Programme de prévention des copropriétés fragiles",
};

const base = (id: string, commune: Commune, url: string) => ({
  id: `agences:${id}`,
  source: "agences" as const,
  communeCode: commune.code,
  place: commune.nom,
  position: commune.position,
  precision: "commune" as const,
  url,
});

async function sportEquipment(communes: Commune[]): Promise<Funding[]> {
  const departments = [...new Set(communes.map((c) => departmentOf(c.code)))];
  const finder = communeFinder(communes);
  const rows = await rowsWhere(SPORT_EQUIP, "Dep", departments);
  return rows.flatMap((row) => {
    const commune = finder.find(str(row.Commune));
    const amount = num(row.Montant_acc);
    if (!commune || !(amount > 0)) return [];
    const total = num(row.Montant_op);
    return [{
      ...base(`cnds-equipement:${str(row.__id)}`, commune, PAGES.sport),
      category: "batiments",
      title: tidyTitle(str(row.Projet)) || "Équipement sportif",
      amount,
      totalCost: total > amount ? total : undefined,
      year: 2015,
      beneficiary: str(row.Porteur_projet) || commune.nom,
      scheme: "CNDS, équipements sportifs",
    } satisfies Funding];
  });
}

async function sportClubs(communes: Commune[]): Promise<Funding[]> {
  const postcodes = [...new Set(communes.flatMap((c) => c.postcodes ?? []))];
  const byPostcode = new Map<string, Commune[]>();
  for (const c of communes) for (const p of c.postcodes ?? []) byPostcode.set(p, [...(byPostcode.get(p) ?? []), c]);
  const rows = await rowsWhere(SPORT_CLUBS, "CP", postcodes, 40);
  return rows.flatMap((row) => {
    const candidates = byPostcode.get(str(row.CP).padStart(5, "0")) ?? [];
    const commune = candidates.length === 1 ? candidates[0] : communeFinder(candidates).find(str(row.Siege));
    const amount = num(row.Subvention);
    if (!commune || !(amount > 0)) return [];
    const club = titleCase(str(row.Beneficiaire));
    return [{
      ...base(`cnds-club:${str(row.__id)}`, commune, PAGES.sport),
      category: "social",
      title: `${str(row.Action) || "Aide au club"} : ${club}`,
      amount,
      year: 2015,
      beneficiary: club,
      scheme: `CNDS, ${titleCase(str(row.FedeNom)) || "sport"}`,
      operating: true,
    } satisfies Funding];
  });
}

async function anah(communes: Commune[]): Promise<Funding[]> {
  const byCode = new Map(communes.map((c) => [c.code, c]));
  const rows = await rowsWhere(ANAH, "com_code", [...byCode.keys()]);
  const seen = new Map<string, Funding>();
  for (const row of rows) {
    const commune = byCode.get(str(row.com_code));
    const id = str(row.id_programme);
    if (!commune || !id || seen.has(id)) continue;
    const type = str(row.type_programme);
    const start = str(row.debut_programme).slice(0, 4);
    const end = str(row.fin_programme).slice(0, 4);
    seen.set(id, {
      ...base(`anah:${id}`, commune, PAGES.anah),
      category: "amenagement",
      title: `${PROGRAMMES[type] ?? type} : ${titleCase(str(row.libelle_programme))}`,
      amount: 0,
      amountUnknown: true,
      year: parseInt(start, 10) || null,
      endYear: parseInt(end, 10) || undefined,
      beneficiary: titleCase(str(row.operateur)) || "Anah",
      scheme: `Anah, ${type}`,
    });
  }
  return [...seen.values()];
}

async function eauLyon(communes: Commune[]): Promise<Funding[]> {
  if (!communes.some((c) => departmentOf(c.code) === "69")) return [];
  const finder = communeFinder(communes);
  const rows = await allRows(EAU_LYON, "");
  return rows.flatMap((row) => {
    const commune = finder.find(str(row.lieu));
    const amount = num(row.montant_obtenu_en_euros);
    if (!commune || !(amount > 0)) return [];
    const point = pointOf(row.the_geom);
    const title = tidyTitle(str(row.action_detaillee)) || str(row.action) || "Projet pour l'eau";
    return [{
      ...base(`eau-lyon:${str(row.gid) || fold(title)}`, commune, PAGES.eau),
      ...(point ? { position: point, precision: "exact" as const } : {}),
      category: classifyText(title) ?? "nature",
      title,
      summary: str(row.volet) || undefined,
      amount,
      year: parseInt(str(row.datemaj).slice(0, 4), 10) || null,
      beneficiary: "Métropole de Lyon",
      scheme: "Agence de l'eau Rhône Méditerranée Corse",
    } satisfies Funding];
  });
}

export async function loadAgences(communes: Commune[]): Promise<Funding[]> {
  const results = await Promise.allSettled([sportEquipment(communes), sportClubs(communes), anah(communes), eauLyon(communes)]);
  const ok = results.filter((r): r is PromiseFulfilledResult<Funding[]> => r.status === "fulfilled");
  if (ok.length === 0) throw new Error("Agences indisponibles");
  return ok.flatMap((r) => r.value);
}
