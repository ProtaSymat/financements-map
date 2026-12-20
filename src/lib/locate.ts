import type { Commune } from "../types";
import { fold } from "./format";

export interface CommuneFinder {
  find: (text: string, placeCode?: string) => Commune | null;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const DEPARTMENTS = [
  "alpes de haute provence", "hautes alpes", "alpes maritimes", "bouches du rhone", "cote d'or", "cotes d'armor", "cotes du nord", "eure et loir", "haute garonne", "ille et vilaine", "indre et loire",
  "loir et cher", "haute loire", "loire atlantique", "lot et garonne", "maine et loire", "haute marne", "meurthe et moselle", "pas de calais", "puy de dome", "pyrenees atlantiques", "hautes pyrenees",
  "pyrenees orientales", "bas rhin", "haut rhin", "haute saone", "saone et loire", "haute savoie", "seine maritime", "seine et marne", "deux sevres", "tarn et garonne", "haute vienne", "territoire de belfort",
  "hauts de seine", "seine saint denis", "val de marne", "val d'oise", "corse du sud", "haute corse", "la reunion",
].map((d) => new RegExp(`(^|[^a-z])${d.split(" ").map(escape).join("[-'\\s]+")}([^a-z]|$)`, "g"));

export const withoutDepartments = (folded: string) => DEPARTMENTS.reduce((t, re) => t.replace(re, "$1 $2"), folded);

export function communeFinder(communes: Commune[]): CommuneFinder {
  const named = communes
    .map((c) => {
      const name = fold(c.nom).replace(/[-'\s]+/g, " ").trim();
      const letters = name.replace(/[^a-z]/g, "");
      if (letters.length < 4) return null;
      const pattern = name.split(" ").map(escape).join("[-'\\s]+").replace(/^saint/, "(?:saint|st)");
      return { commune: c, length: name.length, re: new RegExp(`(^|[^a-z])${pattern}([^a-z]|$)`) };
    })
    .filter((x): x is { commune: Commune; length: number; re: RegExp } => x !== null)
    .sort((a, b) => b.length - a.length);
  const byCode = new Map(communes.map((c) => [c.code, c]));

  return {
    find(text, placeCode) {
      const t = withoutDepartments(fold(text));
      const hit = named.find((n) => n.re.test(t));
      if (hit) return hit.commune;
      return byCode.get((placeCode ?? "").trim()) ?? null;
    },
  };
}
