import { departmentOf } from "./boamp";
import { dataUrl, getJson } from "./http";
import type { Row } from "./tabular";

interface Mirrored {
  by: string[];
  kind: "commune" | "dep";
  deps: string[];
}

interface Index {
  built: string;
  resources: Record<string, Mirrored>;
  fondsvert?: { id: string; year: number }[];
}

interface Shard {
  cols: string[];
  rows: (string | number | null)[][];
}

let index: Promise<Index | null> | null = null;

export const mirrorIndex = () => (index ??= getJson<Index>(dataUrl("tab/index.json")).catch(() => null));

const clean = (v: unknown) => {
  const s = (v === null || v === undefined ? "" : String(v)).trim().toUpperCase();
  return /^\d+\.0$/.test(s) ? s.slice(0, -2) : s;
};

export function normalize(v: unknown, kind: Mirrored["kind"]): string {
  const s = clean(v);
  if (kind === "dep") return /^\d$/.test(s) ? `0${s}` : s;
  return /^\d{4}$/.test(s) ? `0${s}` : s;
}

export async function mirrorRows(resource: string, column: string, values: (string | number)[]): Promise<Row[] | null> {
  const idx = await mirrorIndex();
  const m = idx?.resources[resource];
  if (!m || !m.by.includes(column)) return null;
  const wanted = new Set(values.map((v) => normalize(v, m.kind)));
  const available = new Set(m.deps);
  const deps = [...new Set([...wanted].map((v) => (m.kind === "dep" ? v : departmentOf(v))))].filter((d) => available.has(d));
  const shards = await Promise.all(deps.map((d) => getJson<Shard>(dataUrl(`tab/${resource}/${d}.json`))));
  const out: Row[] = [];
  for (const shard of shards) {
    const at = shard.cols.indexOf(column);
    if (at < 0) continue;
    for (const values of shard.rows) {
      if (!wanted.has(normalize(values[at], m.kind))) continue;
      const row: Row = {};
      shard.cols.forEach((c, i) => (row[c] = values[i]));
      out.push(row);
    }
  }
  return out;
}
