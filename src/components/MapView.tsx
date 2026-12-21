import { ChoroplethLayer, ChoroplethLegend, type ChoroplethData } from "./Choropleth";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CircleMarker, MapContainer, Marker, Popup, ScaleControl, TileLayer, ZoomControl, useMap } from "react-leaflet";
import L from "leaflet";
import type { Funding, LatLng } from "../types";
import type { Territory } from "../api/territory";
import type { Basemap } from "../lib/urlState";
import type { CommuneTotal } from "../lib/aggregate";
import { circleRadius } from "../lib/aggregate";
import { CATEGORIES, CATEGORY_KEYS, SOURCES } from "../lib/categories";
import { bboxOf, toLeafletRings } from "../lib/geometry";
import { amountText, euros, fold, plural } from "../lib/format";
import { FundingCard } from "./FundingCard";
import { WorldLayer, WorldLegend, type WorldData } from "./WorldLayer";
import { CategoryBadge } from "./CategoryBadge";

const wmts = (layer: string, format: "image/png" | "image/jpeg") =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&FORMAT=${format}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;

const ATTRIBUTION: Record<Basemap, string> = {
  plan: "© IGN – Géoplateforme",
  ortho: "© IGN – Géoplateforme (BD ORTHO)",
};

const zoneRenderer = L.svg({ padding: 0.5 });
const FUNDING_PANE = "fundings";
const fundingRenderer = L.canvas({ padding: 0.4, pane: FUNDING_PANE });
const START_ZOOM = 12;
const FIT_PADDING = L.point(30, 30);

export type MapBounds = [[number, number], [number, number]];

interface Props {
  territory: Territory | null;
  anchor: { pos: LatLng; label: string } | null;
  items: Funding[];
  communes: CommuneTotal[] | null;
  hidden: boolean;
  loading: boolean;
  total: number;
  basemap: Basemap;
  light: boolean;
  cadastre: boolean;
  selected: Funding | null;
  focus: { bounds: MapBounds; key: number } | null;
  flyTo: { pos: LatLng; key: number } | null;
  onSelect: (f: Funding) => void;
  onClose: (f: Funding) => void;
  onCommune: (code: string) => void;
  onPickPoint: (p: LatLng) => void;
  overlay?: ReactNode;
  choropleth?: ChoroplethData | null;
  onChoroPick?: (code: string) => void;
  world?: WorldData | null;
  onWorldPick?: (code: string) => void;
}

function Controller({ territory, anchor, flyTo, focus, world }: { territory: Territory | null; anchor: Props["anchor"]; flyTo: Props["flyTo"]; focus: Props["focus"]; world: boolean }) {
  const map = useMap();
  const lat = anchor?.pos.lat;
  const lng = anchor?.pos.lng;
  useEffect(() => {
    if (lat === undefined || lng === undefined || world) return;
    const target = L.latLng(lat, lng);
    if (map.getZoom() < 10 || !map.getBounds().pad(-0.1).contains(target)) map.setView(target, Math.max(START_ZOOM, Math.min(map.getZoom(), 14)), { animate: false });
  }, [lat, lng, map, world]);
  useEffect(() => {
    if (!territory || world) return;
    const b = bboxOf(territory.shape);
    const bounds = L.latLngBounds([b.minLat, b.minLng], [b.maxLat, b.maxLng]);
    const zoom = map.getBoundsZoom(bounds, false, FIT_PADDING.multiplyBy(2));
    const near = map.getBounds().intersects(bounds) && Math.abs(map.getZoom() - zoom) <= 3;
    if (near) map.flyToBounds(bounds, { padding: FIT_PADDING, duration: 0.5 });
    else map.fitBounds(bounds, { padding: FIT_PADDING, animate: false });
  }, [territory, map, world]);
  useEffect(() => {
    if (focus) map.flyToBounds(focus.bounds, { padding: FIT_PADDING, duration: 0.6, maxZoom: 16 });
  }, [focus, map]);
  useEffect(() => {
    if (!flyTo) return;
    const zoom = Math.max(map.getZoom(), 14);
    const height = map.getSize().y;
    const lift = height < 700 ? Math.max(140, height / 2 - 50) : 140;
    const target = map.unproject(map.project([flyTo.pos.lat, flyTo.pos.lng], zoom).subtract([0, lift]), zoom);
    const far = map.distance(map.getCenter(), target) > 20000;
    if (far) map.setView(target, zoom, { animate: false });
    else map.flyTo(target, zoom, { duration: 0.5 });
  }, [flyTo, map]);
  return null;
}

function ContextPicker({ onPick }: { onPick: (p: LatLng) => void }) {
  const map = useMap();
  useEffect(() => {
    const h = (e: L.LeafletMouseEvent) => {
      e.originalEvent.preventDefault();
      onPick({ lat: e.latlng.lat, lng: e.latlng.lng });
    };
    map.on("contextmenu", h);
    return () => {
      map.off("contextmenu", h);
    };
  }, [map, onPick]);
  return null;
}

function anchorIcon(label: string) {
  const safe = label.replace(/[<>&"]/g, "");
  return L.divIcon({
    className: "cm-wrap",
    html: `<div class="cm"><i class="ring"></i><i class="ring r2"></i><i class="ring r3"></i><i class="core"></i><span class="tag">${safe}</span></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

const narrow = () => window.matchMedia("(max-width: 900px)").matches;

function PopupWatcher() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    let watch: ResizeObserver | null = null;
    let changes: MutationObserver | null = null;
    const open = (e: L.PopupEvent) => {
      container.classList.add("has-popup");
      const content = e.popup.getElement()?.querySelector<HTMLElement>(".leaflet-popup-content");
      if (!content) return;
      const mapBox = () => container.getBoundingClientRect();
      const settle = () => {
        map.off("moveend", settle);
        clearTimeout(timer);
        const top = e.popup.getElement()?.getBoundingClientRect().top;
        const limit = mapBox().top + 8;
        if (top !== undefined && top < limit && map.hasLayer(e.popup)) map.panBy([0, top - limit], { duration: 0.3 });
      };
      const fit = () => {
        content.style.maxHeight = "";
        const extra = content.scrollHeight - content.clientHeight;
        const height = e.popup.getElement()?.getBoundingClientRect().height ?? 0;
        if (extra > 0 && extra < 48 && height + extra + 40 < mapBox().height) content.style.maxHeight = `${content.scrollHeight}px`;
      };
      const timer = setTimeout(settle, 900);
      map.on("moveend", settle);
      watch?.disconnect();
      changes?.disconnect();
      watch = new ResizeObserver(() => requestAnimationFrame(fit));
      watch.observe(content);
      changes = new MutationObserver(() => requestAnimationFrame(fit));
      changes.observe(content, { childList: true, subtree: true });
      requestAnimationFrame(fit);
    };
    const close = () => {
      container.classList.remove("has-popup");
      watch?.disconnect();
      changes?.disconnect();
      watch = null;
      changes = null;
    };
    map.on("popupopen", open);
    map.on("popupclose", close);
    return () => {
      map.off("popupopen", open);
      map.off("popupclose", close);
      watch?.disconnect();
      changes?.disconnect();
    };
  }, [map]);
  return null;
}

function PopupBar({ children }: { children?: ReactNode }) {
  const map = useMap();
  return (
    <div className="pop-bar">
      <div className="pop-bar-left">{children}</div>
      <button type="button" className="pop-x" aria-label="Fermer" title="Fermer" onClick={() => map.closePopup()}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}

const samePlace = (a: LatLng, b: LatLng) => Math.abs(a.lat - b.lat) < 2e-5 && Math.abs(a.lng - b.lng) < 2e-5;

function SelectedPopup({ f, items, onSelect, onClose, onBack, backCount }: { f: Funding; items: Funding[]; onSelect: Props["onSelect"]; onClose: (f: Funding) => void; onBack?: () => void; backCount?: number }) {
  const others = useMemo(() => items.filter((o) => o !== f && samePlace(o.position, f.position)).sort((a, b) => b.amount - a.amount), [f, items]);
  const at = useMemo(() => L.latLng(f.position.lat, f.position.lng), [f]);
  return (
    <Popup position={at} autoPan={narrow()} autoPanPadding={L.point(12, 12)} minWidth={270} maxWidth={320} closeButton={false} eventHandlers={{ remove: () => onClose(f) }}>
      <PopupBar>
        {onBack && (
          <button type="button" className="grp-back" onClick={onBack}>
            <span aria-hidden="true">‹</span> Revenir à la liste ({backCount?.toLocaleString("fr-FR")})
          </button>
        )}
      </PopupBar>
      <FundingCard f={f} />
      {!onBack && others.length > 0 && (
        <div className="grp-pop">
          <div className="grp-addr">{plural(others.length, "autre financement", "autres financements")} au même endroit</div>
          <ul>
            {others.slice(0, 30).map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => onSelect(o)}>
                  <CategoryBadge category={o.category} size={20} />
                  <span className="grp-txt">
                    <b>{o.title}</b>
                    <span>{amountText(o)}{o.year ? `, ${o.year}` : ""}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Popup>
  );
}

const BASE_STYLE: L.PathOptions = { color: "#fff", weight: 1.2 };
const SELECTED_STYLE: L.PathOptions = { color: "#0f172a", weight: 3 };
const HIT_SLOP = 14;
const MIN_RADIUS = 5;
const MERGE_PX = 46;
const LIST_STEP = 40;
const hoverRenderer = L.svg({ padding: 0.1, pane: FUNDING_PANE });
const UI = ".leaflet-control, .leaflet-popup, .leaflet-tooltip, .map-tools, .drawer, .tl, .tl-mini, .inspect-card, .measure-card, .choro-legend, .hud, button, a, input, select, label";
const DRAG_TOLERANCE = 6;

interface Group {
  at: L.LatLng;
  items: Funding[];
  total: number;
  unknown: number;
}

interface Dot extends Group {
  key: string;
  p: L.Point;
  r: number;
}

function pick(dots: Dot[], at: L.Point, slop = HIT_SLOP): Dot | null {
  let best: Dot | null = null;
  let bestScore = Infinity;
  for (const d of dots) {
    const gap = Math.max(0, at.distanceTo(d.p) - d.r);
    if (gap > slop) continue;
    const score = gap * 1000 + d.r;
    if (score < bestScore) {
      best = d;
      bestScore = score;
    }
  }
  return best;
}

function cluster(sorted: Funding[], map: L.Map): Dot[] {
  const zoom = map.getZoom();
  const cells = new Map<string, Dot[]>();
  const dots: Dot[] = [];
  for (const f of sorted) {
    const p = map.project([f.position.lat, f.position.lng], zoom);
    const cx = Math.floor(p.x / MERGE_PX);
    const cy = Math.floor(p.y / MERGE_PX);
    let host: Dot | null = null;
    let best = MERGE_PX;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const d of cells.get(`${cx + dx}:${cy + dy}`) ?? []) {
          const dist = d.p.distanceTo(p);
          if (dist < best) {
            best = dist;
            host = d;
          }
        }
    if (host) {
      host.items.push(f);
      if (f.amountUnknown) host.unknown++;
      else host.total += f.amount;
      continue;
    }
    const d: Dot = { key: f.id, at: L.latLng(f.position.lat, f.position.lng), p, r: 0, items: [f], total: f.amountUnknown ? 0 : f.amount, unknown: f.amountUnknown ? 1 : 0 };
    dots.push(d);
    const k = `${cx}:${cy}`;
    cells.set(k, [...(cells.get(k) ?? []), d]);
  }
  const max = Math.max(0, ...dots.map((d) => d.total));
  for (const d of dots) {
    const n = d.items.length;
    if (n === 1) d.r = Math.max(MIN_RADIUS, circleRadius(d.total, max));
    else d.r = Math.max(n < 10 ? 14 : n < 100 ? 16 : n < 1000 ? 18 : 23, circleRadius(d.total, max, 14, 34));
  }
  return dots;
}

const countLabel = (n: number) => (n < 1000 ? String(n) : `${(Math.round(n / 100) / 10).toLocaleString("fr-FR")}\u202fk`);

function groupIcon(d: Dot) {
  const counts = new Map<string, number>();
  for (const f of d.items) counts.set(f.category, (counts.get(f.category) ?? 0) + 1);
  let acc = 0;
  const stops = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, c]) => {
      const from = (acc / d.items.length) * 360;
      acc += c;
      const color = CATEGORIES[k as keyof typeof CATEGORIES].color;
      return `${color} ${from.toFixed(1)}deg ${((acc / d.items.length) * 360).toFixed(1)}deg`;
    });
  const size = Math.round(d.r * 2);
  return L.divIcon({
    className: "grp-wrap",
    html: `<div class="grp" style="width:${size}px;height:${size}px;background:conic-gradient(${stops.join(",")})"><b>${countLabel(d.items.length)}</b></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function tipHtml(d: Dot) {
  if (d.items.length === 1) {
    const f = d.items[0];
    return `<b>${escapeHtml(f.title)}</b><br>${escapeHtml(amountText(f))}${f.year ? `, ${f.year}` : ""}<br><span>Cliquer pour le détail</span>`;
  }
  const unknown = d.unknown ? `<br>dont ${plural(d.unknown, "projet", "projets")} sans montant publié` : "";
  return `<b>${plural(d.items.length, "financement", "financements")} ici</b><br>${escapeHtml(euros(d.total))}${unknown}<br><span>Cliquer pour voir la liste</span>`;
}

function FundingLayer({ items, selected, onSelect, onGroup }: { items: Funding[]; selected: Funding | null; onSelect: Props["onSelect"]; onGroup: (g: Group) => void }) {
  const map = useMap();
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onGroupRef = useRef(onGroup);
  onGroupRef.current = onGroup;
  const markers = useRef(new Map<string, L.CircleMarker>());
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!map.getPane(FUNDING_PANE)) {
      const pane = map.createPane(FUNDING_PANE);
      pane.style.zIndex = "450";
      pane.style.pointerEvents = "none";
    }
    const sorted = [...items].sort((a, b) => b.amount - a.amount);
    const group = L.featureGroup().addTo(map);
    const singles = new Map<string, L.CircleMarker>();
    const groups = new Map<string, L.Marker>();
    let dots: Dot[] = [];
    let drawn = new Set<string>();

    const draw = () => {
      const view = map.getPixelBounds().pad(0.4);
      const next = new Set<string>();
      for (const d of dots) {
        if (!view.contains(d.p)) continue;
        const key = d.items.length === 1 ? d.key : `${d.key}:${d.items.length}:${Math.round(d.r)}`;
        next.add(key);
        if (drawn.has(key)) continue;
        if (d.items.length === 1) {
          const f = d.items[0];
          let m = singles.get(f.id);
          if (!m) {
            m = L.circleMarker(d.at, { ...BASE_STYLE, renderer: fundingRenderer, radius: d.r, fillColor: CATEGORIES[f.category].color, fillOpacity: f.amountUnknown ? 0.35 : 0.72, interactive: false });
            singles.set(f.id, m);
          } else m.setRadius(d.r);
          group.addLayer(m);
        } else {
          let m = groups.get(key);
          if (!m) {
            m = L.marker(d.at, { icon: groupIcon(d), pane: FUNDING_PANE, interactive: false, keyboard: false });
            groups.set(key, m);
          }
          group.addLayer(m);
        }
      }
      for (const key of drawn) {
        if (next.has(key)) continue;
        const m = singles.get(key) ?? groups.get(key);
        if (m) group.removeLayer(m);
      }
      drawn = next;
    };

    const rebuild = () => {
      dots = cluster(sorted, map);
      group.clearLayers();
      groups.clear();
      drawn = new Set();
      draw();
      markers.current = new Map([...singles].filter(([id]) => drawn.has(id)));
      setVersion((v) => v + 1);
    };

    const ring = L.circleMarker([0, 0], { renderer: hoverRenderer, radius: 0, color: "#0f172a", weight: 3, fill: false, interactive: false, opacity: 0 }).addTo(map);
    const tip = L.tooltip({ direction: "top", className: "pin-tip", offset: [0, -6], opacity: 1 });
    let hovered: Dot | null = null;
    let frame = 0;
    const container = map.getContainer();
    const idle = () => !container.classList.contains("tool-active");
    const toAbs = (e: MouseEvent) => map.mouseEventToLayerPoint(e).add(map.getPixelOrigin());

    const setHover = (d: Dot | null) => {
      if (d === hovered) return;
      hovered = d;
      container.classList.toggle("over-funding", !!d);
      if (!d) {
        ring.setStyle({ opacity: 0 });
        map.closeTooltip(tip);
        return;
      }
      ring.setLatLng(d.at).setRadius(d.r + 3).setStyle({ opacity: 1 });
      tip.setLatLng(map.unproject(d.p.subtract([0, d.r]), map.getZoom())).setContent(tipHtml(d));
      map.openTooltip(tip);
    };

    const onMap = (e: MouseEvent) => e.target instanceof Element && !e.target.closest(UI) && container.contains(e.target);
    let down: { x: number; y: number } | null = null;
    const onMove = (e: MouseEvent) => {
      if (!idle() || !onMap(e) || e.buttons) return setHover(null);
      const point = toAbs(e);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setHover(pick(dots, point)));
    };
    const onDown = (e: MouseEvent) => {
      down = { x: e.clientX, y: e.clientY };
      if (idle() && onMap(e)) {
        cancelAnimationFrame(frame);
        setHover(pick(dots, toAbs(e)));
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!idle() || !onMap(e)) return;
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > DRAG_TOLERANCE) return;
      const touch = "pointerType" in e && (e as PointerEvent).pointerType === "touch";
      const d = !touch && hovered ? hovered : pick(dots, toAbs(e), touch ? HIT_SLOP * 2 : HIT_SLOP);
      if (!d) return;
      setHover(null);
      if (d.items.length === 1) onSelectRef.current(d.items[0]);
      else onGroupRef.current({ at: d.at, items: d.items, total: d.total, unknown: d.unknown });
    };
    const onOut = () => setHover(null);
    const onZoomStart = () => setHover(null);

    rebuild();
    container.addEventListener("mousemove", onMove);
    container.addEventListener("mousedown", onDown);
    container.addEventListener("click", onClick);
    container.addEventListener("mouseleave", onOut);
    map.on("zoomstart", onZoomStart);
    map.on("zoomend viewreset", rebuild);
    map.on("moveend", draw);
    return () => {
      cancelAnimationFrame(frame);
      container.removeEventListener("mousemove", onMove);
      container.removeEventListener("mousedown", onDown);
      container.removeEventListener("click", onClick);
      container.removeEventListener("mouseleave", onOut);
      map.off("zoomstart", onZoomStart);
      map.off("zoomend viewreset", rebuild);
      map.off("moveend", draw);
      setHover(null);
      ring.remove();
      group.remove();
    };
  }, [items, map]);

  useEffect(() => {
    const m = selected ? markers.current.get(selected.id) : undefined;
    if (!m) return;
    m.setStyle(SELECTED_STYLE);
    m.bringToFront();
    return () => {
      m.setStyle(BASE_STYLE);
    };
  }, [selected, items, version]);

  return null;
}

function GroupPopup({ g, onPick, onClose }: { g: Group; onPick: (f: Funding) => void; onClose: () => void }) {
  const map = useMap();
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(LIST_STEP);
  const rows = useMemo(() => {
    const q = fold(query.trim());
    const list = q ? g.items.filter((f) => fold(`${f.title} ${f.beneficiary} ${f.place}`).includes(q)) : g.items;
    return [...list].sort((a, b) => Number(!!a.amountUnknown) - Number(!!b.amountUnknown) || b.amount - a.amount);
  }, [g, query]);
  const spread = useMemo(() => {
    const b = L.latLngBounds(g.items.map((f) => [f.position.lat, f.position.lng]));
    return b.getNorthEast().equals(b.getSouthWest(), 1e-5) ? null : b;
  }, [g]);
  return (
    <Popup position={g.at} minWidth={300} maxWidth={340} closeButton={false} autoPanPadding={L.point(40, 40)} eventHandlers={{ remove: onClose }}>
      <PopupBar>
        <h3 className="pop-title">{plural(g.items.length, "financement", "financements")} ici</h3>
      </PopupBar>
      <div className="grp-list">
        <div className="grp-total">
          <b>{euros(g.total)}</b>
          {g.unknown > 0 && <span>et {plural(g.unknown, "projet", "projets")} sans montant publié</span>}
        </div>
        {!spread && <p className="grp-note">{g.items.every((f) => f.precision === "exact") ? "Tous ces projets sont à la même adresse." : "Ces projets n'ont pas d'adresse précise dans les données publiées : ils sont placés au centre de la commune ou chez l'acheteur."}</p>}
        {g.items.length > 8 && <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher dans cette liste" aria-label="Chercher dans cette liste" />}
        <ul>
          {rows.slice(0, shown).map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => onPick(f)}>
                <CategoryBadge category={f.category} size={24} />
                <span className="grp-txt">
                  <b>{f.title}</b>
                  <span>{[SOURCES[f.source].label, f.year].filter(Boolean).join(", ")}</span>
                </span>
                <span className={"grp-amount" + (f.amountUnknown ? " unknown" : "")}>{f.amountUnknown ? "non publié" : euros(f.amount)}</span>
              </button>
            </li>
          ))}
          {rows.length === 0 && <li className="grp-empty">Aucun résultat pour cette recherche</li>}
        </ul>
        {rows.length > shown && (
          <button type="button" className="grp-more" onClick={() => setShown((n) => n + LIST_STEP)}>
            Afficher les suivants ({rows.length - shown} restants)
          </button>
        )}
        {spread && (
          <button type="button" className="link" onClick={() => map.flyToBounds(spread, { padding: FIT_PADDING, maxZoom: 18, duration: 0.5 })}>
            Zoomer pour les voir séparément
          </button>
        )}
      </div>
    </Popup>
  );
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function CommuneCircles({ rows, onCommune }: { rows: CommuneTotal[]; onCommune: (code: string) => void }) {
  const max = rows[0]?.amount ?? 0;
  return (
    <>
      {rows.map((r) => (
        <CircleMarker
          key={r.commune.code}
          center={[r.commune.position.lat, r.commune.position.lng]}
          radius={circleRadius(r.amount, max, 6, 42)}
          pathOptions={{ color: "#fff", weight: 1.5, fillColor: CATEGORIES[r.main].color, fillOpacity: 0.7 }}
        >
          <Popup minWidth={240} closeButton={false}>
            <PopupBar>
              <h3 className="pop-title">{r.commune.nom}</h3>
            </PopupBar>
            <div className="commune-pop">
              <div className="fcard-amount">
                <b>{euros(r.amount)}</b>
                <span>{plural(r.count, "financement", "financements")}</span>
              </div>
              <ul className="commune-cats">
                {CATEGORY_KEYS.filter((k) => r.byCategory[k])
                  .sort((a, b) => (r.byCategory[b] ?? 0) - (r.byCategory[a] ?? 0))
                  .map((k) => (
                    <li key={k}>
                      <i style={{ background: CATEGORIES[k].color }} />
                      <span>{CATEGORIES[k].label}</span>
                      <b>{euros(r.byCategory[k] ?? 0)}</b>
                    </li>
                  ))}
              </ul>
              <button type="button" className="link" onClick={() => onCommune(r.commune.code)}>Voir la liste de cette commune</button>
            </div>
          </Popup>
        </CircleMarker>
      ))}
    </>
  );
}

const ZONE_STYLE: L.PolylineOptions = { color: "#2563eb", weight: 2.5, dashArray: "8 8", fill: false, interactive: false, renderer: zoneRenderer };

function ZoneOutline({ territory }: { territory: Territory }) {
  const map = useMap();
  useEffect(() => {
    const layer = L.polygon(toLeafletRings(territory.shape), ZONE_STYLE).addTo(map);
    return () => {
      layer.remove();
    };
  }, [map, territory]);
  return null;
}

export function MapView(p: Props) {
  const anchorMarker = useMemo(() => (p.anchor ? anchorIcon(p.anchor.label) : null), [p.anchor]);
  const [group, setGroup] = useState<Group | null>(null);
  const [back, setBack] = useState<Group | null>(null);
  const { onSelect } = p;
  const closeGroup = useCallback(() => setGroup(null), []);
  const pickFromGroup = useCallback(
    (f: Funding) => {
      setBack(group);
      onSelect(f);
    },
    [onSelect, group],
  );
  const backTo = back && p.selected && back.items.includes(p.selected) ? back : null;
  return (
    <MapContainer center={p.anchor ? [p.anchor.pos.lat, p.anchor.pos.lng] : [46.6, 2.5]} zoom={p.anchor ? START_ZOOM : 6} minZoom={4} maxZoom={19} zoomSnap={0.25} zoomControl={false} attributionControl={false} preferCanvas className={"map" + (p.light ? " map-light" : "")}>
      <ZoomControl position="topright" />
      <ScaleControl position="bottomleft" imperial={false} maxWidth={120} />
      {p.basemap === "plan" && <TileLayer key="plan" url={wmts("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "image/png")} maxNativeZoom={19} maxZoom={19} updateWhenZooming={false} keepBuffer={3} />}
      {p.basemap === "ortho" && <TileLayer key="ortho" url={wmts("ORTHOIMAGERY.ORTHOPHOTOS", "image/jpeg")} maxNativeZoom={19} maxZoom={19} updateWhenZooming={false} keepBuffer={3} />}
      {p.cadastre && <TileLayer key="cadastre" url={wmts("CADASTRALPARCELS.PARCELLAIRE_EXPRESS", "image/png")} minZoom={13} maxNativeZoom={19} maxZoom={19} opacity={0.85} zIndex={5} />}
      <Controller territory={p.territory} anchor={p.anchor} flyTo={p.flyTo} focus={p.focus} world={!!p.world} />
      <ContextPicker onPick={p.onPickPoint} />
      <PopupWatcher />

      {p.world && <WorldLayer data={p.world} onPick={(code) => p.onWorldPick?.(code)} />}
      {p.world && <WorldLegend totals={p.world.totals} />}
      {!p.world && p.territory && <ZoneOutline key={`zone-${p.territory.key}`} territory={p.territory} />}
      {!p.world && p.anchor && anchorMarker && <Marker position={[p.anchor.pos.lat, p.anchor.pos.lng]} icon={anchorMarker} interactive={false} keyboard={false} />}

      {p.choropleth && p.territory && <ChoroplethLayer data={p.choropleth} onPick={(code) => p.onChoroPick?.(code)} />}
      {p.choropleth && <ChoroplethLegend data={p.choropleth} />}
      {!p.world && !p.hidden && !p.choropleth && p.communes && <CommuneCircles rows={p.communes} onCommune={p.onCommune} />}
      {!p.world && !p.hidden && !p.choropleth && !p.communes && <FundingLayer items={p.items} selected={p.selected} onSelect={p.onSelect} onGroup={setGroup} />}
      {!p.world && !p.hidden && !p.choropleth && !p.communes && group && <GroupPopup key={`${group.at.lat}:${group.at.lng}:${group.items.length}`} g={group} onPick={pickFromGroup} onClose={closeGroup} />}
      {!p.world && !p.hidden && !p.choropleth && p.selected && <SelectedPopup key={p.selected.id} f={p.selected} items={p.items} onSelect={p.onSelect} onClose={p.onClose} onBack={backTo ? () => setGroup(backTo) : undefined} backCount={backTo?.items.length} />}

      {!p.world && p.territory && (
        <div className="hud" key={`hud-${p.territory.key}`}>
          <span className={"hud-dot" + (p.loading ? " busy" : "")} />
          <b>{p.territory.label}</b>
          <span className="hud-count">{p.loading && p.items.length === 0 ? "Chargement des financements" : `${euros(p.total)}, ${plural(p.items.length, "financement", "financements")}`}</span>
        </div>
      )}

      {p.overlay}
      <div className="attribution">{ATTRIBUTION[p.basemap]}</div>
    </MapContainer>
  );
}
