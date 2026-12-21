import { useEffect, useMemo, useRef, useState } from "react";
import { CircleMarker, Polygon, Polyline, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import type { Funding, LatLng } from "../types";
import { formatArea, formatLength, pathLengthKm, polygonAreaKm2, ringOf } from "../lib/measure";
import { containsFn } from "../lib/geometry";
import { totalsOf } from "../lib/aggregate";
import { CATEGORIES, CATEGORY_KEYS } from "../lib/categories";
import { euros, plural } from "../lib/format";
import { coarsePointer } from "../lib/device";

const LINE = { color: "#0f172a", weight: 2.5 };
const PREVIEW = { color: "#0f172a", weight: 2, dashArray: "6 6", opacity: 0.7 };
const VERTEX = { color: "#fff", weight: 2, fillColor: "#0f172a", fillOpacity: 1 };

const samePoint = (a: LatLng, b: LatLng) => Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lng - b.lng) < 1e-7;

interface Props {
  kind: "distance" | "area";
  items: Funding[];
  fundingsHidden: boolean;
  onToggleFundings: () => void;
}

export function MeasureLayer({ kind, items, fundingsHidden, onToggleFundings }: Props) {
  const map = useMap();
  const [pts, setPts] = useState<LatLng[]>([]);
  const [cursor, setCursor] = useState<LatLng | null>(null);
  const [done, setDone] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(done);
  doneRef.current = done;

  useEffect(() => {
    setPts([]);
    setDone(false);
  }, [kind]);

  const finish = () => {
    setPts((p) => p.filter((q, i) => i === 0 || !samePoint(q, p[i - 1])));
    setDone(true);
  };

  useMapEvents({
    click: (e) => {
      const p = { lat: e.latlng.lat, lng: e.latlng.lng };
      if (doneRef.current) {
        setDone(false);
        setPts([p]);
      } else setPts((list) => [...list, p]);
    },
    dblclick: () => finish(),
    mousemove: (e) => setCursor({ lat: e.latlng.lat, lng: e.latlng.lng }),
    mouseout: () => setCursor(null),
  });

  useEffect(() => {
    map.doubleClickZoom.disable();
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      if (e.key === "Escape") {
        setPts([]);
        setDone(false);
      }
      if (e.key === "Backspace" && !doneRef.current) setPts((p) => p.slice(0, -1));
      if (e.key === "Enter") finish();
    };
    window.addEventListener("keydown", onKey);
    if (barRef.current) {
      L.DomEvent.disableClickPropagation(barRef.current);
      L.DomEvent.disableScrollPropagation(barRef.current);
    }
    return () => {
      map.doubleClickZoom.enable();
      window.removeEventListener("keydown", onKey);
    };
  }, [map]);

  const live = !done && cursor && pts.length > 0 ? [...pts, cursor] : pts;
  const ll = (list: LatLng[]) => list.map((p) => [p.lat, p.lng] as [number, number]);
  const area = kind === "area" ? polygonAreaKm2(live) : 0;
  const length = pathLengthKm(live, kind === "area");
  const last = live[live.length - 1];

  const inside = useMemo(() => {
    if (kind !== "area" || pts.length < 3) return null;
    const test = containsFn({ type: "Polygon", coordinates: [ringOf(pts)] });
    return totalsOf(items.filter((f) => test(f.position)));
  }, [kind, pts, items]);

  const topCategories = inside
    ? CATEGORY_KEYS.filter((k) => inside.byCategory[k].amount > 0)
        .sort((a, b) => inside.byCategory[b].amount - inside.byCategory[a].amount)
        .slice(0, 3)
    : [];

  const result =
    kind === "distance"
      ? pts.length > 1 || (pts.length === 1 && !done && cursor) ? formatLength(length) : null
      : live.length > 2 ? formatArea(area) : null;

  const verb = coarsePointer() ? "Touche" : "Clique sur";
  const enough = kind === "distance" ? pts.length > 1 : pts.length > 2;
  const hint =
    pts.length === 0
      ? kind === "distance" ? `${verb} la carte pour placer le départ` : `${verb} la carte pour placer les coins de la surface`
      : done ? `${verb} la carte pour une nouvelle mesure` : enough ? `${verb} la carte pour ajouter un point, ou termine` : `${verb} la carte pour placer le point suivant`;

  return (
    <>
      {kind === "area" && live.length > 2 && <Polygon positions={ll(live)} pathOptions={{ ...LINE, fillColor: "#0f172a", fillOpacity: 0.08, dashArray: done ? undefined : "6 6" }} interactive={false} />}
      {kind === "distance" && pts.length > 1 && <Polyline positions={ll(pts)} pathOptions={LINE} interactive={false} />}
      {kind === "distance" && !done && cursor && pts.length > 0 && <Polyline positions={ll([pts[pts.length - 1], cursor])} pathOptions={PREVIEW} interactive={false} />}
      {pts.map((p, i) => (
        <CircleMarker key={i} center={[p.lat, p.lng]} radius={4} pathOptions={VERTEX} interactive={false} />
      ))}
      {result && last && (
        <CircleMarker key={`label-${done}-${pts.length}`} center={[last.lat, last.lng]} radius={0} pathOptions={{ opacity: 0, fillOpacity: 0 }} interactive={false}>
          <Tooltip permanent direction="right" offset={[10, 0]} className="measure-tip">{result}</Tooltip>
        </CircleMarker>
      )}
      <div className="measure-card" ref={barRef}>
        <div className="measure-head">
          <span className="measure-kind">{kind === "distance" ? "Distance" : "Surface"}</span>
          {pts.length > 0 && (
            <div className="measure-actions">
              {!done && pts.length > 1 && (
                <button type="button" className="measure-clear" title="Retirer le dernier point (Retour arrière)" onClick={() => setPts((p) => p.slice(0, -1))}>
                  Annuler
                </button>
              )}
              {done || !enough ? (
                <button type="button" className="measure-clear" title="Effacer (Échap)" onClick={() => { setPts([]); setDone(false); }}>
                  Effacer
                </button>
              ) : (
                <button type="button" className="measure-done" title="Terminer (Entrée ou double-clic)" onClick={finish}>
                  Terminer
                </button>
              )}
            </div>
          )}
        </div>
        {result && <b className="measure-value">{result}</b>}
        {kind === "area" && live.length > 2 && <span className="measure-sub">Périmètre {formatLength(length)}</span>}
        {inside && (
          <div className="measure-funds">
            <div className="measure-funds-head">
              <b>{euros(inside.amount)}</b>
              <span>{inside.count ? plural(inside.count, "financement", "financements") : "Aucun financement"}</span>
            </div>
            {topCategories.map((k) => (
              <div key={k} className="measure-cat">
                <i style={{ background: CATEGORIES[k].color }} />
                <span>{CATEGORIES[k].label}</span>
                <b>{euros(inside.byCategory[k].amount)}</b>
              </div>
            ))}
          </div>
        )}
        <span className="measure-hint">{hint}</span>
        <label className="measure-toggle">
          <input type="checkbox" checked={fundingsHidden} onChange={onToggleFundings} />
          Masquer les financements
        </label>
      </div>
    </>
  );
}
