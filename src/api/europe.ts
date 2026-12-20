import type { Funding } from "../types";
import { OBJECTIVE_LABELS, europeCategory } from "../lib/classify";
import { tidyTitle } from "../lib/format";
import { bboxOf, containsFn, type AreaGeometry } from "../lib/geometry";
import { getJson } from "./http";

type Row = [string, string, number, number, number | null, number | null, number, number, string];

const base = `${import.meta.env.BASE_URL}data/europe/`;

export async function loadEurope(shape: AreaGeometry): Promise<Funding[]> {
  const index = await getJson<{ tiles: string[] }>(`${base}index.json`);
  const available = new Set(index.tiles);
  const b = bboxOf(shape);
  const keys: string[] = [];
  for (let lat = Math.floor(b.minLat); lat <= Math.floor(b.maxLat); lat++)
    for (let lng = Math.floor(b.minLng); lng <= Math.floor(b.maxLng); lng++) if (available.has(`${lat}_${lng}`)) keys.push(`${lat}_${lng}`);
  const inside = containsFn(shape);
  const tiles = await Promise.all(keys.map((k) => getJson<Row[]>(`${base}${k}.json`)));
  const out: Funding[] = [];
  for (const [item, label, eu, total, start, end, lat, lng, objectives] of tiles.flat()) {
    const position = { lat, lng };
    if (!(eu > 0) || !inside(position)) continue;
    const title = tidyTitle(label) || "Projet européen";
    const ids = objectives ? objectives.split(",") : [];
    out.push({
      id: `europe:${item}`,
      source: "europe",
      category: europeCategory(ids, title),
      title,
      amount: eu,
      totalCost: total > eu ? total : undefined,
      year: start,
      endYear: end || undefined,
      beneficiary: "",
      scheme: ids.map((o) => OBJECTIVE_LABELS[o]).filter(Boolean)[0],
      place: "",
      position,
      precision: "exact",
      url: `https://kohesio.ec.europa.eu/fr/projects/${item}`,
    });
  }
  return out;
}
