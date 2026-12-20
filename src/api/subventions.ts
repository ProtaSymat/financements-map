import type { Commune, Funding } from "../types";
import { classifyText } from "../lib/classify";
import { fold, tidyTitle } from "../lib/format";
import { communeFinder } from "../lib/locate";
import { chunks, getJson, mapLimit } from "./http";

type Row = Record<string, string | number | null | undefined>;

interface Feed {
  id: string;
  funder: string;
  region?: string;
  base: string;
  datasets: string[];
  text: string[];
  title: string[];
  beneficiary: string;
  amount: string;
  date: string;
  year?: string;
  code?: string;
  lat?: string;
  lng?: string;
  page: string;
}

const ODS = "https://data.opendatasoft.com";
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const FEEDS: Feed[] = [
  {
    id: "bretagne",
    funder: "Région Bretagne",
    region: "53",
    base: "https://data.bretagne.bzh",
    datasets: ["subventions_attribuees_scdl0"],
    text: ["objet", "nombeneficiaire"],
    title: ["objet"],
    beneficiary: "nombeneficiaire",
    amount: "montant",
    date: "dateconvention",
    code: "dossier_commune_insee",
    lat: "dossier_latitude",
    lng: "dossier_longitude",
    page: "https://data.bretagne.bzh/explore/dataset/subventions_attribuees_scdl0/",
  },
  {
    id: "occitanie",
    funder: "Région Occitanie",
    region: "76",
    base: ODS,
    datasets: ["subventions-du-conseil-regional@occitanie"],
    text: ["objet", "nombeneficiaire"],
    title: ["objet"],
    beneficiary: "nombeneficiaire",
    amount: "montant_vote",
    date: "date_de_decision",
    year: "annee_decision",
    page: "https://data.laregion.fr/explore/dataset/subventions-du-conseil-regional/",
  },
  {
    id: "paysdelaloire",
    funder: "Région Pays de la Loire",
    region: "52",
    base: "https://data.paysdelaloire.fr",
    datasets: ["subventions-de-la-region-des-pays-de-la-loire"],
    text: ["libelle_dossier", "libelle_operation", "libelle_tiers"],
    title: ["libelle_dossier", "libelle_operation"],
    beneficiary: "libelle_tiers",
    amount: "vote_a_jour",
    date: "date_execution",
    page: "https://data.paysdelaloire.fr/explore/dataset/subventions-de-la-region-des-pays-de-la-loire/",
  },
  {
    id: "centrevaldeloire",
    funder: "Région Centre-Val de Loire",
    region: "24",
    base: ODS,
    datasets: range(2018, 2026).map((y) => `conventions-de-subventions-attribuees-par-la-region-centre-val-de-loire-${y}@centrevaldeloire`),
    text: ["objet", "nombeneficiaire"],
    title: ["objet"],
    beneficiary: "nombeneficiaire",
    amount: "montant",
    date: "dateconvention",
    page: "https://www.data.gouv.fr/fr/organizations/region-centre-val-de-loire/",
  },
  {
    id: "cdc",
    funder: "Banque des territoires",
    base: "https://opendata.caissedesdepots.fr",
    datasets: ["subventions-attribuees-par-la-caisse-des-depots-depuis-01012018"],
    text: ["objet", "nombeneficiaire"],
    title: ["objet"],
    beneficiary: "nombeneficiaire",
    amount: "montant",
    date: "dateconvention",
    page: "https://opendata.caissedesdepots.fr/explore/dataset/subventions-attribuees-par-la-caisse-des-depots-depuis-01012018/",
  },
];

const NORMANDIE = "2093a159-a697-4aa6-8fef-da9963743971";
const TABULAR = "https://tabular-api.data.gouv.fr/api/resources";
const NORMANDIE_PAGE = "https://www.data.gouv.fr/fr/datasets/subventions-de-la-region-normandie-2016-a-2025/";
const MAX_AMOUNT = 200_000_000;
const OPERATING = /^(forfait|dotation annuelle|fonctionnement|subvention de fonctionnement|bourse|aide individuelle)|\bdgf\b|dotation globale de fonctionnement|credits de fonctionnement/;
const PREFIX = /^\s*(cp|cr|cd)\s+\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\s*[-–:]?\s*/i;

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : s);
const searchable = (nom: string) => nom.replace(/^(le|la|les|l') ?/i, "").replace(/"/g, "");

function citedDepartments(text: string): string[] {
  return Array.from(text.matchAll(/\((\d[\dab])\)/gi), (m) => m[1].toUpperCase());
}

function exportUrl(feed: Feed, dataset: string, group: string[]): string {
  const where = feed.code ? `${feed.code} in (${group.map((c) => `"${c}"`).join(",")})` : group.flatMap((n) => feed.text.map((f) => `search(${f},"${n}")`)).join(" or ");
  const extra = [feed.year, feed.code, feed.lat, feed.lng].filter((f): f is string => !!f);
  const select = Array.from(new Set([...feed.title, ...feed.text, feed.beneficiary, feed.amount, feed.date, ...extra])).join(",");
  return `${feed.base}/api/explore/v2.1/catalog/datasets/${encodeURIComponent(dataset)}/exports/json?select=${select}&where=${encodeURIComponent(where)}`;
}

function toFunding(id: string, title: string, beneficiary: string, amount: number, date: string, year: number | null, commune: Commune, precision: Funding["precision"], scheme: string, url: string): Funding | null {
  if (!(amount > 0) || amount > MAX_AMOUNT) return null;
  const clean = tidyTitle(title.replace(PREFIX, "")) || `Subvention à ${titleCase(beneficiary)}`;
  return {
    id,
    source: "subventions",
    category: classifyText(`${clean} ${beneficiary}`) ?? "services",
    title: clean,
    amount,
    year,
    date: date || undefined,
    beneficiary: titleCase(beneficiary) || commune.nom,
    scheme,
    communeCode: commune.code,
    place: commune.nom,
    position: commune.position,
    precision,
    operating: OPERATING.test(fold(clean)) || undefined,
    url,
  };
}

async function loadFeed(feed: Feed, communes: Commune[]): Promise<Funding[]> {
  const local = feed.region ? communes.filter((c) => c.region === feed.region) : communes;
  if (local.length === 0) return [];
  const finder = communeFinder(local);
  const byCode = new Map(local.map((c) => [c.code, c]));
  const keys = feed.code ? [...byCode.keys()] : local.map((c) => searchable(c.nom)).filter((n) => n.replace(/[^a-z]/gi, "").length >= 4);
  const jobs = feed.datasets.flatMap((dataset) => chunks(keys, feed.code ? 60 : 12).map((group) => ({ dataset, group })));
  const pages = await mapLimit(jobs, 3, ({ dataset, group }) => getJson<Row[]>(exportUrl(feed, dataset, group)).catch(() => [] as Row[]));
  const out: Funding[] = [];
  const seen = new Set<string>();
  for (const row of pages.flat()) {
    const title = feed.title.map((f) => str(row[f])).find((t) => t) ?? "";
    const text = feed.text.map((f) => str(row[f])).join(" ");
    const commune = feed.code ? byCode.get(str(row[feed.code])) : finder.find(text);
    if (!commune) continue;
    const depts = citedDepartments(text);
    if (!feed.code && depts.length > 0 && !depts.includes(commune.code.slice(0, 2))) continue;
    const amount = Number(row[feed.amount]);
    const date = str(row[feed.date]).slice(0, 10);
    const year = parseInt(feed.year ? str(row[feed.year]) : date.slice(0, 4), 10) || null;
    const key = `${feed.id}:${fold(title)}:${Math.round(amount)}:${date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const f = toFunding(`subventions:${key}`, title, str(row[feed.beneficiary]), amount, date, year, commune, feed.code ? "commune" : "cited", feed.funder, feed.page);
    if (!f) continue;
    const lat = Number(feed.lat ? row[feed.lat] : NaN);
    const lng = Number(feed.lng ? row[feed.lng] : NaN);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0) {
      f.position = { lat, lng };
      f.precision = "exact";
    }
    out.push(f);
  }
  return out;
}

interface Page {
  data: Row[];
  links: { next: string | null };
}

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

async function loadNormandie(communes: Commune[]): Promise<Funding[]> {
  const local = communes.filter((c) => c.region === "28");
  if (local.length === 0) return [];
  const byCode = new Map(local.map((c) => [c.code, c]));
  const groups = chunks([...byCode.keys()], 60);
  const pages = await mapLimit(groups, 3, (codes) => allPages(`${TABULAR}/${NORMANDIE}/data/?localisationcodeinsee__in=${codes.join(",")}&page_size=50`));
  return pages.flat().flatMap((row) => {
    const commune = byCode.get(str(row.localisationcodeinsee));
    if (!commune) return [];
    const date = str(row.datedecisiontri).slice(0, 10).replace(/\//g, "-");
    const year = Number(row.annee) || parseInt(date.slice(0, 4), 10) || null;
    const f = toFunding(`subventions:normandie:${str(row.__id)}`, str(row.objet), str(row.nombeneficiaire), Number(row.montant), date, year, commune, "commune", "Région Normandie", NORMANDIE_PAGE);
    return f ? [f] : [];
  });
}

export async function loadSubventions(communes: Commune[]): Promise<Funding[]> {
  const results = await Promise.allSettled([loadNormandie(communes), ...FEEDS.map((feed) => loadFeed(feed, communes))]);
  const ok = results.filter((r): r is PromiseFulfilledResult<Funding[]> => r.status === "fulfilled");
  if (ok.length === 0) throw new Error("Subventions indisponibles");
  return ok.flatMap((r) => r.value);
}
