import type { CategoryKey, Commune, Funding } from "../types";
import { classifyText } from "../lib/classify";
import { fold } from "../lib/format";
import { chunks, getJson, mapLimit } from "./http";
import { mirrorRows } from "./mirror";
import { num, pointOf, rowsWhere, type Row } from "./tabular";

const BASE = "bd069434-e9da-4667-8152-f63a64d0945d";
const RESOURCE = `https://tabular-api.data.gouv.fr/api/resources/${BASE}/data/`;
const COLUMNS = ["unite_patrimoniale_concernee_code_commune", "beneficiaire_code_commune"];
const PAGE = "https://www.data.gouv.fr/fr/datasets/donnees-essentielles-des-conventions-de-subvention-5/";


interface Page {
  data: Row[];
  links: { next: string | null };
}

const LABELS: [RegExp, string][] = [
  [/restaurat\S* imm.*class/, "Restauration d'un monument classé"],
  [/restaurat\S* imm.*inscr/, "Restauration d'un monument inscrit"],
  [/objet mobilier/, "Restauration d'objets protégés"],
  [/etude/, "Étude patrimoniale"],
  [/musee/, "Travaux de musée"],
  [/spectacle|lieux sv/, "Travaux d'un lieu de spectacle"],
  [/espaces proteges/, "Travaux en espace protégé"],
  [/patrimoine/, "Patrimoine"],
];

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const cleanActivity = (s: string) => s.replace(/RestauratḞ/g, "Restauration").replace(/\s+/g, " ").trim();
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : s);

async function allPages(url: string): Promise<Row[]> {
  const rows: Row[] = [];
  let next: string | null = url;
  while (next) {
    const page: Page = await getJson<Page>(next);
    rows.push(...page.data);
    next = page.links.next;
  }
  return rows;
}

const filters = "montant_engage__strictly_greater=0&page_size=200";
const RELANCE = "4b798b56-c1d4-4ad4-8395-cf7709d817bf";
const RELANCE_PAGE = "https://www.data.gouv.fr/fr/datasets/plan-de-relance-projets-soutenus-par-le-ministere-de-la-culture/";

async function loadRelanceCulture(communes: Commune[]): Promise<Funding[]> {
  const byCode = new Map(communes.map((c) => [c.code, c]));
  const rows = await rowsWhere(RELANCE, "code_insee", [...byCode.keys()]);
  return rows.flatMap((row) => {
    const commune = byCode.get(str(row.code_insee));
    const amount = num(row["Montant (€)"]);
    if (!commune || !(amount > 0)) return [];
    const point = pointOf(row["Coordonnees GPS [lat,lon]"]);
    const place = str(row["Monument/Etablissement/Lieu"]);
    const operation = str(row["Opération"]);
    const f: Funding = {
      id: `culture:relance:${str(row.Identifiant_deps) || str(row.__id)}`,
      source: "culture",
      category: "batiments",
      title: place ? `${operation || "Travaux"} : ${place}` : operation || "Projet culturel",
      amount,
      year: 2021,
      beneficiary: str(row.Nom_Basilic) || place || commune.nom,
      scheme: `Plan de relance, ${str(row["Enveloppe du plan de relance"]) || "culture"}`,
      communeCode: commune.code,
      place: commune.nom,
      position: point ?? commune.position,
      precision: point ? "exact" : "commune",
      url: RELANCE_PAGE,
    };
    return [f];
  });
}

export async function loadCulture(communes: Commune[]): Promise<Funding[]> {
  const [base, relance] = await Promise.all([loadCultureBase(communes), loadRelanceCulture(communes).catch(() => [] as Funding[])]);
  return [...base, ...relance];
}

async function loadCultureBase(communes: Commune[]): Promise<Funding[]> {
  const byCode = new Map(communes.map((c) => [c.code, c]));
  const codes = [...byCode.keys()];
  const local = await Promise.all(COLUMNS.map((column) => mirrorRows(BASE, column, codes).catch(() => null)));
  const pages = local.every((rows) => rows !== null)
    ? (local as Row[][])
    : await mapLimit(
        chunks(codes, 60).flatMap((group) => COLUMNS.map((column) => `${RESOURCE}?${column}__in=${group.join(",")}&${filters}`)),
        3,
        allPages,
      );
  const seen = new Set<string>();
  const groups = new Map<string, Funding>();
  for (const row of pages.flat()) {
    const rowId = str(row.__id);
    if (seen.has(rowId)) continue;
    seen.add(rowId);
    const activity = cleanActivity(str(row.activite_libelle_long));
    const a = fold(activity);
    const monumentCode = str(row.unite_patrimoniale_concernee_code_commune);
    const commune = monumentCode ? byCode.get(monumentCode) : byCode.get(str(row.beneficiaire_code_commune));
    const amount = Number(row.montant_engage);
    if (!commune || !(amount > 0)) continue;
    const monument = str(row.unite_patrimoniale_concernee_appellation);
    const operating = str(row.type_fonctionnement_investissement) !== "Investissement";
    const label = operating ? activity || "Aide culturelle" : (LABELS.find(([re]) => re.test(a))?.[1] ?? "Investissement culturel");
    const title = monument ? `${label} : ${monument}` : label;
    const beneficiary = titleCase(str(row.beneficiaire_nom));
    const year = Number(row.annee) || null;
    const key = `${commune.code}:${fold(title)}:${fold(beneficiary)}:${year}:${operating ? "f" : "i"}`;
    const prev = groups.get(key);
    if (prev) {
      prev.amount += amount;
      continue;
    }
    const category: CategoryKey = !operating && (monument || /restauration|musee|spectacle/.test(fold(label))) ? "batiments" : classifyText(activity) ?? "social";
    groups.set(key, {
      id: `culture:${key}`,
      source: "culture",
      category,
      title,
      summary: operating ? undefined : activity,
      amount,
      year,
      beneficiary: beneficiary || commune.nom,
      scheme: str(row.programme_libelle) || undefined,
      communeCode: commune.code,
      place: commune.nom,
      position: commune.position,
      precision: "commune",
      operating: operating || undefined,
      url: PAGE,
    });
  }
  return [...groups.values()];
}
