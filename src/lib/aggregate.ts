import type { CategoryKey, Commune, Funding, LatLng, SourceKey } from "../types";
import { CATEGORY_KEYS, SOURCE_KEYS } from "./categories";
import { distanceKm } from "./geo";

export interface Totals {
  amount: number;
  count: number;
  byCategory: Record<CategoryKey, { amount: number; count: number }>;
  bySource: Record<SourceKey, { amount: number; count: number }>;
  years: [number, number] | null;
}

export function totalsOf(items: Funding[]): Totals {
  const byCategory = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, { amount: 0, count: 0 }])) as Totals["byCategory"];
  const bySource = Object.fromEntries(SOURCE_KEYS.map((k) => [k, { amount: 0, count: 0 }])) as Totals["bySource"];
  let amount = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const f of items) {
    amount += f.amount;
    byCategory[f.category].amount += f.amount;
    byCategory[f.category].count++;
    bySource[f.source].amount += f.amount;
    bySource[f.source].count++;
    if (f.year !== null) {
      min = Math.min(min, f.year);
      max = Math.max(max, f.year);
    }
  }
  return { amount, count: items.length, byCategory, bySource, years: Number.isFinite(min) ? [min, max] : null };
}

export interface CommuneTotal {
  commune: Commune;
  amount: number;
  count: number;
  main: CategoryKey;
  byCategory: Partial<Record<CategoryKey, number>>;
}

export function nearestCommune(communes: Commune[], p: LatLng): Commune | null {
  let best: Commune | null = null;
  let bestD = Infinity;
  for (const c of communes) {
    const d = distanceKm(c.position, p);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

export function communeTotals(items: Funding[], communes: Commune[]): CommuneTotal[] {
  const byCode = new Map(communes.map((c) => [c.code, c]));
  const out = new Map<string, CommuneTotal>();
  for (const f of items) {
    const commune = (f.communeCode && byCode.get(f.communeCode)) || nearestCommune(communes, f.position);
    if (!commune) continue;
    let t = out.get(commune.code);
    if (!t) {
      t = { commune, amount: 0, count: 0, main: f.category, byCategory: {} };
      out.set(commune.code, t);
    }
    t.amount += f.amount;
    t.count++;
    t.byCategory[f.category] = (t.byCategory[f.category] ?? 0) + f.amount;
  }
  for (const t of out.values()) {
    let best = -1;
    for (const [k, v] of Object.entries(t.byCategory) as [CategoryKey, number][])
      if (v > best) {
        best = v;
        t.main = k;
      }
  }
  return [...out.values()].sort((a, b) => b.amount - a.amount);
}

export function circleRadius(amount: number, max: number, minPx = 4, maxPx = 30): number {
  if (max <= 0 || amount <= 0) return minPx;
  return minPx + (maxPx - minPx) * Math.sqrt(Math.min(1, amount / max));
}
