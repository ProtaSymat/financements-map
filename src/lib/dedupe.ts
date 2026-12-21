import type { Funding, SourceKey } from "../types";
import { fold } from "./format";

const PAIRS: [SourceKey, SourceKey][] = [
  ["collectivites", "subventions"],
  ["culture", "associations"],
  ["agences", "associations"],
];

const overlapping = new Map<SourceKey, Set<SourceKey>>();
for (const [a, b] of PAIRS) {
  overlapping.set(a, (overlapping.get(a) ?? new Set()).add(b));
  overlapping.set(b, (overlapping.get(b) ?? new Set()).add(a));
}

const LEGAL = /\b(association|asso|commune|ville|mairie|de|du|des|la|le|les|l|d|sas|sarl|sa|eurl|scop|sci|gip|syndicat|intercommunal|ccas|et)\b/g;

export function nameKey(name: string): string {
  return fold(name).replace(/[^a-z0-9]+/g, " ").replace(LEGAL, " ").replace(/\s+/g, "").slice(0, 40);
}

const PRECISION = { exact: 4, cited: 3, commune: 2, buyer: 1 } as Record<string, number>;

const score = (f: Funding) => (PRECISION[f.precision] ?? 0) * 10 + (f.url ? 2 : 0) + (f.title.length > 20 ? 1 : 0);

const keyOf = (f: Funding) => {
  if (f.amountUnknown || !(f.amount > 0) || !f.year || !overlapping.has(f.source)) return null;
  const who = nameKey(f.beneficiary);
  return who ? `${who}|${Math.round(f.amount)}|${f.year}` : null;
};

export function mergeDuplicates(current: Funding[], added: Funding[]): Funding[] {
  if (added.length === 0) return current;
  const index = new Map<string, number[]>();
  const out = current.slice();
  out.forEach((f, i) => {
    const k = keyOf(f);
    if (k) index.set(k, [...(index.get(k) ?? []), i]);
  });
  for (const f of added) {
    const k = keyOf(f);
    const twin = k ? (index.get(k) ?? []).find((i) => out[i].source !== f.source && overlapping.get(f.source)?.has(out[i].source)) : undefined;
    if (twin === undefined) {
      if (k) index.set(k, [...(index.get(k) ?? []), out.length]);
      out.push(f);
      continue;
    }
    const kept = out[twin];
    const [winner, loser] = score(f) > score(kept) ? [f, kept] : [kept, f];
    out[twin] = { ...winner, alsoIn: [...new Set([...(winner.alsoIn ?? []), loser.source, ...(loser.alsoIn ?? [])])].filter((s) => s !== winner.source) };
  }
  return out;
}
