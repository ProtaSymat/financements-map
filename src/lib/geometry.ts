import type { LatLng } from "../types";

export type Position = [number, number];
export interface PolygonGeometry {
  type: "Polygon";
  coordinates: Position[][];
}
export interface MultiPolygonGeometry {
  type: "MultiPolygon";
  coordinates: Position[][][];
}
export type AreaGeometry = PolygonGeometry | MultiPolygonGeometry;

export interface BBox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

const EARTH_R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

export const polygonsOf = (g: AreaGeometry): Position[][][] => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);

export function bboxOf(g: AreaGeometry): BBox {
  const b = { minLng: Infinity, minLat: Infinity, maxLng: -Infinity, maxLat: -Infinity };
  for (const poly of polygonsOf(g))
    for (const [lng, lat] of poly[0]) {
      if (lng < b.minLng) b.minLng = lng;
      if (lng > b.maxLng) b.maxLng = lng;
      if (lat < b.minLat) b.minLat = lat;
      if (lat > b.maxLat) b.maxLat = lat;
    }
  return b;
}

const inBBox = (b: BBox, p: LatLng) => p.lng >= b.minLng && p.lng <= b.maxLng && p.lat >= b.minLat && p.lat <= b.maxLat;

function inRing(ring: Position[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function containsPoint(g: AreaGeometry, p: LatLng): boolean {
  for (const poly of polygonsOf(g)) {
    if (!inRing(poly[0], p.lng, p.lat)) continue;
    if (poly.slice(1).some((hole) => inRing(hole, p.lng, p.lat))) continue;
    return true;
  }
  return false;
}

export function containsFn(g: AreaGeometry): (p: LatLng) => boolean {
  const b = bboxOf(g);
  return (p) => inBBox(b, p) && containsPoint(g, p);
}

function ringArea(ring: Position[]): number {
  let total = 0;
  for (let i = 0; i < ring.length; i++) {
    const [l1, p1] = ring[i];
    const [l2, p2] = ring[(i + 1) % ring.length];
    total += rad(l2 - l1) * (2 + Math.sin(rad(p1)) + Math.sin(rad(p2)));
  }
  return Math.abs((total * EARTH_R * EARTH_R) / 2);
}

export function areaKm2(g: AreaGeometry): number {
  let m2 = 0;
  for (const poly of polygonsOf(g)) m2 += ringArea(poly[0]) - poly.slice(1).reduce((s, h) => s + ringArea(h), 0);
  return m2 / 1e6;
}

export function circlePolygon(center: LatLng, radiusKm: number, steps = 72): PolygonGeometry {
  const ring: Position[] = [];
  const dLat = radiusKm / 111.32;
  const dLng = radiusKm / (111.32 * Math.cos(rad(center.lat)));
  for (let i = 0; i <= steps; i++) {
    const a = (2 * Math.PI * (i % steps)) / steps;
    ring.push([center.lng + Math.cos(a) * dLng, center.lat + Math.sin(a) * dLat]);
  }
  return { type: "Polygon", coordinates: [ring] };
}

export function destination(from: LatLng, km: number, bearingDeg: number): LatLng {
  const a = rad(bearingDeg);
  return {
    lat: from.lat + (Math.cos(a) * km) / 111.32,
    lng: from.lng + (Math.sin(a) * km) / (111.32 * Math.cos(rad(from.lat))),
  };
}

export const toLeafletRings = (g: AreaGeometry): [number, number][][][] =>
  polygonsOf(g).map((poly) => poly.map((ring) => ring.map(([lng, lat]) => [lat, lng] as [number, number])));
