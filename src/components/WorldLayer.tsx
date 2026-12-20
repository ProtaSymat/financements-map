import { memo, useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { Polygon, Tooltip, useMap } from "react-leaflet";
import type { Country } from "../api/monde";
import { STEPS, breaksOf } from "./Choropleth";
import { euros, plural } from "../lib/format";

const NO_DATA = "#e5e7eb";
const WORLD_ZOOM = 2;

export interface WorldData {
  countries: Country[];
  totals: Map<string, { amount: number; count: number }>;
  selected: string | null;
}

const classOf = (value: number, breaks: number[]) => {
  let i = 0;
  while (i < breaks.length && value >= breaks[i]) i++;
  return i;
};

export const WorldLayer = memo(function WorldLayer({ data, onPick }: { data: WorldData; onPick: (code: string) => void }) {
  const map = useMap();
  useEffect(() => {
    const center = map.getCenter();
    const zoom = map.getZoom();
    map.setMinZoom(1);
    map.setView([22, 12], map.getSize().x > 900 ? WORLD_ZOOM : 1, { animate: false });
    return () => {
      map.setMinZoom(4);
      map.setView(center, zoom, { animate: false });
    };
  }, [map]);
  const breaks = useMemo(() => breaksOf([...data.totals.values()].map((t) => t.amount)), [data.totals]);
  useEffect(() => {
    const c = data.selected ? data.countries.find((x) => x.code === data.selected) : null;
    if (!c) return;
    const b = L.latLngBounds(c.polygons.flatMap((poly) => poly[0].map(([x, y]) => [y, x] as [number, number])));
    if (b.getEast() - b.getWest() < 180) map.flyToBounds(b, { padding: [60, 60], maxZoom: 6, duration: 0.6 });
  }, [data.selected, data.countries, map]);
  const shapes = useMemo(() => data.countries.map((c) => ({ c, rings: c.polygons.map((poly) => poly.map((ring) => ring.map(([x, y]) => [y, x] as [number, number]))) })), [data.countries]);
  return (
    <>
      {shapes.map(({ c, rings }) => {
        const t = data.totals.get(c.code);
        const sel = c.code === data.selected;
        return (
          <Polygon
            key={`${c.code}-${sel ? 1 : 0}`}
            positions={rings}
            pathOptions={{ color: sel ? "#0f172a" : "#ffffff", weight: sel ? 2.5 : 0.8, fillColor: t ? STEPS[classOf(t.amount, breaks)] : NO_DATA, fillOpacity: t ? 0.7 : 0.5 }}
            eventHandlers={{ click: () => t && onPick(c.code) }}
          >
            <Tooltip sticky direction="top" opacity={1} className="choro-tip">
              <b>{c.name}</b>
              <span>{t ? `${euros(t.amount)}, ${plural(t.count, "projet", "projets")}` : "aucun projet publié"}</span>
            </Tooltip>
          </Polygon>
        );
      })}
    </>
  );
});

export function WorldLegend({ totals }: { totals: WorldData["totals"] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) L.DomEvent.disableClickPropagation(ref.current);
  }, []);
  const values = useMemo(() => [...totals.values()].map((t) => t.amount), [totals]);
  const breaks = useMemo(() => breaksOf(values), [values]);
  const bounds = [Math.min(...values), ...breaks, Math.max(...values)];
  return (
    <div className="choro-legend" ref={ref}>
      <b>Argent engagé par la France</b>
      <span className="choro-period">projets de l'AFD, dons et prêts</span>
      <ul>
        {STEPS.map((color, i) => (
          <li key={color}>
            <i style={{ background: color }} />
            {euros(bounds[i])} à {euros(bounds[i + 1])}
          </li>
        ))}
        <li>
          <i style={{ background: NO_DATA }} />
          aucun projet publié
        </li>
      </ul>
    </div>
  );
}
