import type { ZoneMode } from "../api/territory";
import type { CategoryKey, LatLng, SourceKey } from "../types";
import { CATEGORY_KEYS, SOURCE_KEYS } from "./categories";

export type Basemap = "plan" | "ortho";
export type View = "projects" | "communes";

export interface ShareState {
  anchor: { pos: LatLng; label: string } | null;
  mode: ZoneMode;
  radiusKm: number;
  basemap: Basemap;
  view: View;
  hiddenCategories: CategoryKey[];
  hiddenSources: SourceKey[];
  query: string;
}

export const DEFAULT_SHARE: ShareState = {
  anchor: null,
  mode: "radius",
  radiusKm: 5,
  basemap: "plan",
  view: "projects",
  hiddenCategories: [],
  hiddenSources: [],
  query: "",
};

export const RADIUS_STEPS = [1, 2, 3, 5, 8, 10, 15, 20];

export function encodeShare(s: ShareState): string {
  if (!s.anchor) return "";
  const p = new URLSearchParams();
  p.set("p", `${s.anchor.pos.lat.toFixed(5)},${s.anchor.pos.lng.toFixed(5)}`);
  p.set("n", s.anchor.label);
  p.set("z", s.mode === "commune" ? "commune" : String(s.radiusKm));
  if (s.basemap !== "plan") p.set("b", s.basemap);
  if (s.view !== "projects") p.set("v", s.view);
  if (s.hiddenCategories.length) p.set("hc", s.hiddenCategories.join(","));
  if (s.hiddenSources.length) p.set("hs", s.hiddenSources.join(","));
  if (s.query) p.set("q", s.query);
  return p.toString();
}

export function decodeShare(hash: string): ShareState {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const out: ShareState = { ...DEFAULT_SHARE };
  const [lat, lng] = (p.get("p") ?? "").split(",").map(Number);
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && p.get("p"))
    out.anchor = { pos: { lat, lng }, label: p.get("n") || "Point choisi" };
  const z = p.get("z");
  if (z === "commune") out.mode = "commune";
  else if (z && RADIUS_STEPS.includes(Number(z))) out.radiusKm = Number(z);
  if (p.get("b") === "ortho") out.basemap = "ortho";
  if (p.get("v") === "communes") out.view = "communes";
  out.hiddenCategories = (p.get("hc") ?? "").split(",").filter((k): k is CategoryKey => (CATEGORY_KEYS as string[]).includes(k));
  out.hiddenSources = (p.get("hs") ?? "").split(",").filter((k): k is SourceKey => (SOURCE_KEYS as string[]).includes(k));
  out.query = p.get("q") ?? "";
  return out;
}
