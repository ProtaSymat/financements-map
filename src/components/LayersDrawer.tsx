import type { Basemap, View } from "../lib/urlState";
import { Drawer } from "./Drawer";

interface Props {
  open: boolean;
  onClose: () => void;
  basemap: Basemap;
  onBasemap: (b: Basemap) => void;
  light: boolean;
  onLight: (v: boolean) => void;
  cadastre: boolean;
  onCadastre: (v: boolean) => void;
  view: View;
  onView: (v: View) => void;
}

export function LayersDrawer({ open, onClose, basemap, onBasemap, light, onLight, cadastre, onCadastre, view, onView }: Props) {
  return (
    <Drawer open={open} onClose={onClose} title="Affichage de la carte" label="Affichage de la carte">
      <div className="drawer-body layers">
        <span className="drawer-label">Financements</span>
        <div className="seg">
          <button type="button" className={view === "projects" ? "on" : ""} onClick={() => onView("projects")}>Par projet</button>
          <button type="button" className={view === "communes" ? "on" : ""} onClick={() => onView("communes")}>Par commune</button>
        </div>
        <span className="drawer-label">Fond de carte</span>
        <div className="seg">
          <button type="button" className={basemap === "plan" ? "on" : ""} onClick={() => onBasemap("plan")}>Plan IGN</button>
          <button type="button" className={basemap === "ortho" ? "on" : ""} onClick={() => onBasemap("ortho")}>Photos aériennes</button>
        </div>
        <label className="small">
          <input type="checkbox" checked={light} onChange={(e) => onLight(e.target.checked)} />
          Fond atténué, pour mieux lire les cercles
        </label>
        <label className="small">
          <input type="checkbox" checked={cadastre} onChange={(e) => onCadastre(e.target.checked)} />
          Parcelles du cadastre (zoom proche)
        </label>
      </div>
    </Drawer>
  );
}
