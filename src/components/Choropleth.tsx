import { memo, useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { Polygon, Tooltip } from "react-leaflet";
import type { Outline } from "../api/budget";
import { fmt } from "../lib/format";

export const STEPS = ["#cce3fd", "#84b9f3", "#338ced", "#1b64be", "#0e3d7e"];
const NO_DATA = "#e5e7eb";

export interface ChoroplethData {
  outlines: Outline[];
  values: Map<string, number>;
  label: string;
  period: string;
  selected: string;
  loading: boolean;
  names: Map<string, string>;
}

export function breaksOf(values: number[]): number[] {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return [];
  if (v.length < 6) {
    const lo = v[0];
    const hi = v[v.length - 1];
    return [1, 2, 3, 4].map((i) => lo + ((hi - lo) * i) / 5);
  }
  return [1, 2, 3, 4].map((i) => v[Math.min(v.length - 1, Math.floor((v.length * i) / 5))]);
}

const classOf = (value: number, breaks: number[]) => {
  let i = 0;
  while (i < breaks.length && value >= breaks[i]) i++;
  return i;
};

const perHab = (v: number) => `${fmt(Math.round(v))} €`;

export const ChoroplethLayer = memo(function ChoroplethLayer({ data, onPick }: { data: ChoroplethData; onPick: (code: string) => void }) {
  const breaks = useMemo(() => breaksOf([...data.values.values()]), [data.values]);
  return (
    <>
      {data.outlines.map((o) => {
        const v = data.values.get(o.code);
        const fill = v === undefined ? NO_DATA : STEPS[classOf(v, breaks)];
        const sel = o.code === data.selected;
        return (
          <Polygon
            key={`${o.code}-${sel ? 1 : 0}`}
            positions={o.rings}
            pathOptions={{ color: sel ? "#0f172a" : "#ffffff", weight: sel ? 3 : 1.2, fillColor: fill, fillOpacity: 0.72 }}
            eventHandlers={{ click: () => onPick(o.code) }}
          >
            <Tooltip sticky direction="top" opacity={1} className="choro-tip">
              <b>{data.names.get(o.code) ?? o.code}</b>
              <span>{v === undefined ? "pas de données" : `${perHab(v)} par habitant`}</span>
            </Tooltip>
          </Polygon>
        );
      })}
    </>
  );
});

export function ChoroplethLegend({ data }: { data: ChoroplethData }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) L.DomEvent.disableClickPropagation(ref.current);
  }, []);
  const breaks = breaksOf([...data.values.values()]);
  const values = [...data.values.values()];
  const lo = values.length ? Math.min(...values) : 0;
  const hi = values.length ? Math.max(...values) : 0;
  const bounds = [lo, ...breaks, hi];
  return (
    <div className="choro-legend" ref={ref}>
      <b>{data.label}</b>
      <span className="choro-period">{data.loading ? "Chargement des comptes…" : `par habitant, ${data.period}`}</span>
      {values.length > 0 && hi - lo < 1 && (
        <ul>
          <li>
            <i style={{ background: STEPS[0] }} />
            {perHab(lo)}
          </li>
        </ul>
      )}
      {values.length > 0 && hi - lo >= 1 && (
        <ul>
          {STEPS.map((c, i) => (
            <li key={c}>
              <i style={{ background: c }} />
              {perHab(bounds[i])} à {perHab(bounds[i + 1])}
            </li>
          ))}
          <li>
            <i style={{ background: NO_DATA }} />
            pas de données
          </li>
        </ul>
      )}
    </div>
  );
}
