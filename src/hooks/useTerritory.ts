import { useEffect, useState } from "react";
import type { LatLng } from "../types";
import { loadTerritory, type Territory, type ZoneMode } from "../api/territory";

export interface Anchor {
  pos: LatLng;
  label: string;
}

export function useTerritory(anchor: Anchor | null, mode: ZoneMode, radiusKm: number) {
  const [territory, setTerritory] = useState<Territory | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!anchor) return;
    let alive = true;
    setLoading(true);
    setError(null);
    const t = setTimeout(() => {
      loadTerritory(anchor.pos, anchor.label, mode, radiusKm)
        .then((z) => alive && setTerritory(z))
        .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : "Zone introuvable."))
        .finally(() => alive && setLoading(false));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [anchor, mode, radiusKm]);

  return { territory, loading, error };
}
