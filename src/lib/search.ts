import type { Funding } from "../types";
import { fold } from "./format";

const SYNONYMS: string[][] = [
  ["rond-point", "rond point", "rondpoint", "giratoire", "carrefour"],
  ["ecole", "groupe scolaire", "scolaire", "maternelle", "elementaire"],
  ["velo", "cyclable", "cycliste"],
  ["eclairage", "luminaire", "candelabre"],
  ["route", "voirie", "chaussee", "enrobe"],
  ["piscine", "centre aquatique", "aquatique"],
  ["salle des fetes", "salle polyvalente"],
  ["eau", "eau potable", "assainissement"],
];

export function searchTerms(query: string): string[][] {
  return fold(query)
    .split(/[,;]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const group = SYNONYMS.find((g) => g.some((w) => w === part || part.includes(w)));
      return group ? Array.from(new Set([part, ...group])) : [part];
    });
}

export function haystack(f: Funding): string {
  return fold([f.title, f.summary, f.beneficiary, f.contractor, f.scheme, f.place].filter(Boolean).join(" "));
}

export function matcher(query: string): ((f: Funding) => boolean) | null {
  const groups = searchTerms(query);
  if (groups.length === 0) return null;
  const cache = new WeakMap<Funding, string>();
  return (f) => {
    let text = cache.get(f);
    if (text === undefined) {
      text = haystack(f);
      cache.set(f, text);
    }
    return groups.some((alternatives) => alternatives.some((w) => text.includes(w)));
  };
}
