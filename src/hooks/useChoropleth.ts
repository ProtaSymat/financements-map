import { useEffect, useState } from "react";
import type { Territory } from "../api/territory";
import { loadChoropleth, loadOutlines, type Outline } from "../api/budget";
import { getJson } from "../api/http";

async function membersOf(territory: Territory): Promise<{ code: string; nom: string }[]> {
  const own = territory.communes.map((c) => ({ code: c.code, nom: c.nom }));
  const epci = territory.communes[0]?.epci;
  if (territory.communes.length > 1 || !epci) return own;
  const list = await getJson<{ code: string; nom: string }[]>(`https://geo.api.gouv.fr/epcis/${epci}/communes?fields=code,nom`).catch(() => own);
  return list.length > 0 ? list : own;
}

export function useChoropleth(territory: Territory | null, active: boolean, indicator: string, year: number | "cumul" | null) {
  const [outlines, setOutlines] = useState<{ key: string; list: Outline[]; names: Map<string, string> } | null>(null);
  const [values, setValues] = useState<Map<string, number>>(new Map());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!active || !territory || outlines?.key === territory.key) return;
    let alive = true;
    membersOf(territory)
      .then(async (members) => {
        const list = await loadOutlines(members.map((m) => m.code));
        if (alive) setOutlines({ key: territory.key, list, names: new Map(members.map((m) => [m.code, m.nom])) });
      })
      .catch(() => alive && setOutlines({ key: territory.key, list: [], names: new Map() }));
    return () => {
      alive = false;
    };
  }, [active, territory, outlines?.key]);

  const codes = outlines && territory && outlines.key === territory.key ? [...outlines.names.keys()].join(",") : null;
  useEffect(() => {
    if (!active || !codes || year === null) return;
    let alive = true;
    setLoading(true);
    loadChoropleth(codes.split(","), indicator, year)
      .then((v) => alive && setValues(v))
      .catch(() => alive && setValues(new Map()))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [active, codes, indicator, year]);

  const ready = outlines && territory && outlines.key === territory.key;
  return { outlines: ready ? outlines.list : [], names: ready ? outlines.names : new Map<string, string>(), values, loading: loading || !ready };
}
