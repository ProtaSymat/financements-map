import { getJson, mapLimit, chunks } from "./http";
import { mirrorRows } from "./mirror";

export type Row = Record<string, string | number | null | undefined>;

const TABULAR = "https://tabular-api.data.gouv.fr/api/resources/";

interface Page {
  data: Row[];
  links: { next: string | null };
}

export const str = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
export const num = (v: unknown) => {
  if (typeof v === "number") return v;
  const n = Number(str(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
export const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : s);

export async function allRows(resource: string, query: string): Promise<Row[]> {
  const rows: Row[] = [];
  let next: string | null = `${TABULAR}${resource}/data/?page_size=200${query ? `&${query}` : ""}`;
  while (next) {
    const page: Page = await getJson<Page>(next);
    rows.push(...page.data);
    next = page.links.next;
  }
  return rows;
}

export async function rowsWhere(resource: string, column: string, values: (string | number)[], size = 60): Promise<Row[]> {
  if (values.length === 0) return [];
  const local = await mirrorRows(resource, column, values).catch(() => null);
  if (local) return local;
  const pages = await mapLimit(chunks(values, size), 3, (group) => allRows(resource, `${encodeURIComponent(column)}__in=${group.map((v) => encodeURIComponent(String(v))).join(",")}`));
  return pages.flat();
}

export function pointOf(v: unknown): { lat: number; lng: number } | null {
  const s = str(v);
  const point = s.match(/POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i);
  if (point) return { lng: Number(point[1]), lat: Number(point[2]) };
  const pair = s.match(/(-?\d+\.\d+)\s*[,;]\s*(-?\d+\.\d+)/);
  if (pair) return { lat: Number(pair[1]), lng: Number(pair[2]) };
  return null;
}
