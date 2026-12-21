import { useEffect, useState } from "react";

const FLUSH_MS = 350;
import type { Funding, SourceKey } from "../types";
import type { Territory } from "../api/territory";
import { loadFondsVert } from "../api/fondsVert";
import { loadAdeme } from "../api/ademe";
import { loadMarches } from "../api/marches";
import { loadBoamp } from "../api/boamp";
import { loadEurope } from "../api/europe";
import { loadSubventions } from "../api/subventions";
import { loadCulture } from "../api/culture";
import { loadCollectivites } from "../api/collectivites";
import { loadRelance } from "../api/relance";
import { loadAgences } from "../api/agences";
import { loadAssociations } from "../api/associations";
import { loadDotations } from "../api/dotations";
import { SOURCE_KEYS } from "../lib/categories";
import { mergeDuplicates } from "../lib/dedupe";

export type SourceState = { state: "idle" } | { state: "loading" } | { state: "done"; count: number } | { state: "error"; message: string };

const allAs = (state: SourceState) => Object.fromEntries(SOURCE_KEYS.map((k) => [k, state])) as Record<SourceKey, SourceState>;
const IDLE = allAs({ state: "idle" });

export function useFundings(territory: Territory | null) {
  const [items, setItems] = useState<Funding[]>([]);
  const [status, setStatus] = useState<Record<SourceKey, SourceState>>(IDLE);

  useEffect(() => {
    setItems([]);
    if (!territory) {
      setStatus(IDLE);
      return;
    }
    let alive = true;
    const contracts = loadMarches(territory.buyers, territory.communes);
    const loaders: Record<SourceKey, () => Promise<Funding[]>> = {
      fondsvert: () => loadFondsVert(territory.communes),
      ademe: () => loadAdeme(territory.shape),
      marches: () => contracts,
      annonces: () => loadBoamp(territory.communes, contracts),
      subventions: () => loadSubventions(territory.communes),
      collectivites: () => loadCollectivites(territory.communes),
      culture: () => loadCulture(territory.communes),
      relance: () => loadRelance(territory.communes),
      agences: () => loadAgences(territory.communes),
      associations: () => loadAssociations(territory.communes),
      europe: () => loadEurope(territory.shape),
      dotations: () => loadDotations(territory.communes),
    };
    setStatus(allAs({ state: "loading" }));
    let pending: Funding[] = [];
    let pendingStatus: Partial<Record<SourceKey, SourceState>> = {};
    let timer = 0;
    let left = SOURCE_KEYS.length;
    const flush = () => {
      timer = 0;
      if (!alive) return;
      const add = pending;
      const st = pendingStatus;
      pending = [];
      pendingStatus = {};
      if (add.length) setItems((prev) => mergeDuplicates(prev, add));
      setStatus((s) => ({ ...s, ...st }));
    };
    const settle = (key: SourceKey, state: SourceState, list: Funding[] = []) => {
      if (!alive) return;
      pending.push(...list);
      pendingStatus[key] = state;
      left--;
      if (left === 0) {
        window.clearTimeout(timer);
        flush();
      } else if (!timer) timer = window.setTimeout(flush, FLUSH_MS);
    };
    for (const key of Object.keys(loaders) as SourceKey[]) {
      loaders[key]()
        .then((list) => settle(key, { state: "done", count: list.length }, list))
        .catch((e: unknown) => settle(key, { state: "error", message: e instanceof Error ? e.message : String(e) }));
    }
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [territory]);

  const loading = Object.values(status).some((s) => s.state === "loading");
  return { items, status, loading };
}
