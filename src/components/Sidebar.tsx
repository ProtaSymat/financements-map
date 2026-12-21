import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { CategoryKey, Funding, SourceKey } from "../types";
import type { Place } from "../api/places";
import type { Territory, ZoneMode } from "../api/territory";
import type { SourceState } from "../hooks/useFundings";
import type { Totals } from "../lib/aggregate";
import { RADIUS_STEPS } from "../lib/urlState";
import { CATEGORIES, CATEGORY_KEYS, SOURCES, SOURCE_KEYS } from "../lib/categories";
import { euros, plural } from "../lib/format";
import { SearchBox } from "./SearchBox";
import { CategoryBadge } from "./CategoryBadge";

export type SortKey = "amount" | "date";

export interface FilterState {
  hiddenCategories: Set<CategoryKey>;
  hiddenSources: Set<SourceKey>;
  query: string;
  yearFrom: number | null;
  yearTo: number | null;
  minAmount: number;
  nature: "all" | "investment" | "operating";
  commune: { code: string; nom: string } | null;
}

export type Panel = "projets" | "tendances" | "budget" | "monde" | "lexique";

const PANELS: [Panel, string][] = [
  ["projets", "Projets"],
  ["tendances", "Tendances"],
  ["budget", "Budget"],
  ["lexique", "Lexique"],
];

interface Props {
  panel: Panel;
  onPanel: (p: Panel) => void;
  alt: ReactNode;
  onPlace: (p: Place) => void;
  onLocate: () => void;
  mode: ZoneMode;
  onMode: (m: ZoneMode) => void;
  radiusKm: number;
  onRadius: (km: number) => void;
  territory: Territory | null;
  zoneLoading: boolean;
  zoneError: string | null;
  message: string;
  status: Record<SourceKey, SourceState>;
  totals: Totals;
  categoryTotals: Totals;
  sourceTotals: Totals;
  years: number[];
  filters: FilterState;
  onFilters: (f: Partial<FilterState>) => void;
  onToggleCategory: (k: CategoryKey) => void;
  onToggleSource: (k: SourceKey) => void;
  sort: SortKey;
  onSort: (s: SortKey) => void;
  visible: Funding[];
  onSelect: (f: Funding) => void;
  selectedId: string | null;
}

const ROW_HEIGHT = 58;
const OVERSCAN = 6;
const MIN_AMOUNTS = [0, 10_000, 100_000, 1_000_000];

function FundingList({ items, onSelect, selectedId }: { items: Funding[]; onSelect: (f: Funding) => void; selectedId: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [first, setFirst] = useState(0);
  const [height, setHeight] = useState(600);

  useEffect(() => {
    const el = ref.current;
    const pane = el?.closest<HTMLElement>(".pane");
    if (!el || !pane) return;
    const update = () => {
      setHeight(pane.clientHeight);
      setFirst(Math.max(0, Math.floor((pane.scrollTop - el.offsetTop) / ROW_HEIGHT)));
    };
    update();
    pane.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(pane);
    return () => {
      pane.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    const pane = el?.closest<HTMLElement>(".pane");
    if (el && pane && pane.scrollTop > el.offsetTop + items.length * ROW_HEIGHT) pane.scrollTop = 0;
  }, [items.length]);

  const start = Math.max(0, first - OVERSCAN);
  const end = Math.min(items.length, first + Math.ceil(height / ROW_HEIGHT) + OVERSCAN);
  return (
    <div className="list" aria-label="Liste des financements" ref={ref}>
      <div style={{ height: items.length * ROW_HEIGHT }}>
        {items.slice(start, end).map((f, i) => (
          <div
            key={f.id}
            className={"item" + (f.id === selectedId ? " sel" : "")}
            style={{ position: "absolute", top: (start + i) * ROW_HEIGHT, left: 0, right: 0, height: ROW_HEIGHT }}
            onClick={() => onSelect(f)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(f))}
            role="button"
            tabIndex={0}
          >
            <CategoryBadge category={f.category} size={26} />
            <div className="item-txt">
              <b>{f.title}</b>
              <span className="item-sub">
                <span>{[SOURCES[f.source].label, f.place, f.year].filter(Boolean).join(", ")}</span>
              </span>
            </div>
            <span className={"item-amount" + (f.amountUnknown ? " unknown" : "")}>{f.amountUnknown ? "non publié" : euros(f.amount)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const CATS_KEY = "fm-cats-open";

function useStoredOpen(key: string, fallback: boolean) {
  const [open, setOpen] = useState(() => {
    const saved = localStorage.getItem(key);
    return saved === null ? fallback : saved === "1";
  });
  useEffect(() => localStorage.setItem(key, open ? "1" : "0"), [key, open]);
  return [open, setOpen] as const;
}

function SourceStatus({ s }: { s: SourceState }) {
  if (s.state === "loading") return <span className="src-spin" aria-label="Chargement" />;
  if (s.state === "error") return <em className="src-err" title={s.message}>indisponible</em>;
  return null;
}

export function Sidebar(p: Props) {
  const f = p.filters;
  const activeFilters = f.hiddenSources.size + (f.yearFrom !== null || f.yearTo !== null ? 1 : 0) + (f.minAmount > 0 ? 1 : 0) + (f.nature !== "all" ? 1 : 0);
  const loadingSources = SOURCE_KEYS.filter((k) => p.status[k].state === "loading");
  const failed = SOURCE_KEYS.filter((k) => p.status[k].state === "error");
  const catAmounts = CATEGORY_KEYS.map((k) => ({ k, ...p.categoryTotals.byCategory[k] }));
  const catTotal = catAmounts.reduce((s, c) => s + (f.hiddenCategories.has(c.k) ? 0 : c.amount), 0);
  const maxCat = Math.max(1, ...catAmounts.map((c) => c.amount));
  const [catsOpen, setCatsOpen] = useStoredOpen(CATS_KEY, window.innerHeight > 1000);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const zoneValue = p.mode === "commune" ? "commune" : String(p.radiusKm);

  return (
    <aside aria-label="Financements de la zone">
      <header className="top">
        <div className="brand">
          <h1>Financements autour de moi</h1>
          <p>Où va l'argent public près de chez toi</p>
        </div>
        <SearchBox onPlace={p.onPlace} onLocate={p.onLocate} />
        <div className="zone-row">
          <label className="zone-select">
            <span>Zone</span>
            <select
              value={zoneValue}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "commune") p.onMode("commune");
                else {
                  p.onRadius(parseInt(v, 10));
                  p.onMode("radius");
                }
              }}
            >
              <option value="commune">Commune seule</option>
              {RADIUS_STEPS.map((km) => (
                <option key={km} value={km}>Rayon de {km} km</option>
              ))}
            </select>
          </label>
          <span
            className={"zone-info" + (p.zoneError ? " zone-error" : "")}
            role="status"
            title={p.territory ? `${plural(p.territory.communes.length, "commune", "communes")} et ${plural(p.territory.buyers.length, "acheteur public", "acheteurs publics")} : mairies, intercommunalités, syndicats, hôpitaux, offices HLM` : undefined}
          >
            {p.zoneLoading
              ? "Recherche…"
              : p.zoneError
                ? p.zoneError
                : p.territory
                  ? plural(p.territory.communes.length, "commune", "communes")
                  : ""}
          </span>
        </div>
        {!p.territory && !p.zoneLoading && !p.zoneError && <p className="hint">{p.message}</p>}
      </header>

      <nav className="tabs" role="tablist" aria-label="Rubriques">
        {PANELS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={p.panel === key} className={p.panel === key ? "on" : ""} onClick={() => p.onPanel(key)} disabled={key !== "lexique" && !p.territory}>
            {label}
          </button>
        ))}
      </nav>

      {p.panel !== "projets" && (
        <div className="pane pane-scroll" key={p.panel} role="tabpanel">
          {p.alt}
        </div>
      )}

      {p.panel === "projets" && !p.territory && (
        <div className="pane pane-scroll empty" role="tabpanel">
          <p>Choisis un lieu pour voir ce qui a été financé autour : routes, écoles, rénovations, équipements sportifs, aides de l'État, de la Région et de l'Europe.</p>
          <p>Pour un endroit précis, comme un rond-point ou une école, prends l'outil « ? » sur la carte (touche I) et clique dessus : tu sauras qui l'a payé, ce qui a été publié et comment demander le coût exact.</p>
          <p>Un mot souligné en pointillés s'explique au survol. Tous les sigles sont dans le lexique.</p>
        </div>
      )}

      {p.territory && p.panel === "projets" && (
        <div className="pane" role="tabpanel">
          <section className="summary" aria-label="Résumé">
            <div className="sum-head">
              <div className="sum-main">
                <span className="sum-label">{f.commune ? f.commune.nom : "Total affiché"}</span>
                <span className="sum-total">{euros(p.totals.amount)}</span>
              </div>
              <div className="sum-meta">
                <span>{plural(p.totals.count, "financement", "financements")}</span>
                {p.totals.years && <span>{p.totals.years[0] === p.totals.years[1] ? `en ${p.totals.years[0]}` : `de ${p.totals.years[0]} à ${p.totals.years[1]}`}</span>}
              </div>
            </div>
            <div className="sum-split">
              <span>Subventions et aides <b>{euros(p.totals.amount - p.totals.bySource.marches.amount - p.totals.bySource.annonces.amount)}</b></span>
              <span>Marchés publics <b>{euros(p.totals.bySource.marches.amount + p.totals.bySource.annonces.amount)}</b></span>
            </div>
            <div className="cats">
              <button type="button" className="cats-head" aria-expanded={catsOpen} onClick={() => setCatsOpen((o) => !o)}>
                <span className="cats-title">Par catégorie</span>
                <span className="cat-stack" aria-hidden="true">
                  {catAmounts
                    .filter((c) => c.amount > 0 && !f.hiddenCategories.has(c.k))
                    .map((c) => (
                      <i key={c.k} style={{ flexGrow: c.amount / Math.max(1, catTotal), background: CATEGORIES[c.k].color }} />
                    ))}
                </span>
                <Chevron open={catsOpen} />
              </button>
              {catsOpen && (
                <ul className="cat-bars">
                  {catAmounts.map((t) => {
                    const off = f.hiddenCategories.has(t.k);
                    return (
                      <li key={t.k}>
                        <button type="button" className={"cat-bar" + (off ? " off" : "")} aria-pressed={!off} title={off ? "Afficher cette catégorie" : "Masquer cette catégorie"} onClick={() => p.onToggleCategory(t.k)} disabled={t.count === 0 && !off}>
                          <CategoryBadge category={t.k} size={20} />
                          <span className="cat-name">{CATEGORIES[t.k].label}</span>
                          <span className="cat-amount">{t.count ? euros(t.amount) : "aucun"}</span>
                          <span className="cat-track"><i style={{ width: `${(t.amount / maxCat) * 100}%`, background: CATEGORIES[t.k].color }} /></span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <div className="list-tools">
            <div className="search-row">
              <input type="search" value={f.query} placeholder="Chercher : école, piscine…" aria-label="Chercher dans les financements" onChange={(e) => p.onFilters({ query: e.target.value })} />
              <button type="button" className={"filters-btn" + (filtersOpen ? " on" : "")} aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>
                Filtres{activeFilters > 0 && <span className="badge">{activeFilters}</span>}
              </button>
            </div>
            {filtersOpen && (
              <div className="filters-body">
                <div className="filter-row">
                  <span>Années</span>
                  <select value={f.yearFrom ?? ""} onChange={(e) => p.onFilters({ yearFrom: e.target.value ? parseInt(e.target.value, 10) : null })} aria-label="Depuis">
                    <option value="">toutes</option>
                    {p.years.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                  <span className="filter-sep">à</span>
                  <select value={f.yearTo ?? ""} onChange={(e) => p.onFilters({ yearTo: e.target.value ? parseInt(e.target.value, 10) : null })} aria-label="Jusqu'à">
                    <option value="">toutes</option>
                    {p.years.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
                <div className="filter-row">
                  <span>Nature</span>
                  <select value={f.nature} onChange={(e) => p.onFilters({ nature: e.target.value as FilterState["nature"] })} aria-label="Nature de la dépense">
                    <option value="all">tout</option>
                    <option value="investment">constructions, travaux, achats</option>
                    <option value="operating">fonctionnement seulement</option>
                  </select>
                </div>
                <div className="filter-row">
                  <span>Montant</span>
                  <select value={f.minAmount} onChange={(e) => p.onFilters({ minAmount: parseInt(e.target.value, 10) })} aria-label="Montant minimum">
                    {MIN_AMOUNTS.map((m) => <option key={m} value={m}>{m === 0 ? "tous les montants" : `${euros(m)} ou plus`}</option>)}
                  </select>
                </div>
                <fieldset className="src-list">
                  <legend>Sources</legend>
                  {SOURCE_KEYS.map((k) => {
                    const t = p.sourceTotals.bySource[k];
                    const on = !f.hiddenSources.has(k);
                    return (
                      <label key={k} className={"src-row" + (on ? "" : " off")} title={SOURCES[k].description}>
                        <input type="checkbox" checked={on} onChange={() => p.onToggleSource(k)} />
                        <span className={`src-dot src-${k}`} />
                        <span className="src-name">{SOURCES[k].label}</span>
                        <SourceStatus s={p.status[k]} />
                        <span className="src-amount">{p.status[k].state !== "done" ? "" : t.count === 0 ? "aucun" : t.amount > 0 ? euros(t.amount) : plural(t.count, "projet", "projets")}</span>
                      </label>
                    );
                  })}
                </fieldset>
              </div>
            )}
            <div className="status-row">
              <span className="status-text" role="status">
                {loadingSources.length > 0
                  ? `Chargement : ${loadingSources.map((k) => SOURCES[k].label).join(", ")}`
                  : failed.length > 0
                    ? `Indisponible : ${failed.map((k) => SOURCES[k].label).join(", ")}`
                    : plural(p.visible.length, "financement", "financements")}
              </span>
              <select className="sort" value={p.sort} onChange={(e) => p.onSort(e.target.value as SortKey)} aria-label="Trier">
                <option value="amount">Plus gros montants</option>
                <option value="date">Plus récents</option>
              </select>
            </div>
            {f.commune && (
              <button type="button" className="chip-clear" onClick={() => p.onFilters({ commune: null })}>
                Commune : {f.commune.nom} <span aria-hidden="true">×</span>
              </button>
            )}
          </div>

          <FundingList items={p.visible} onSelect={p.onSelect} selectedId={p.selectedId} />
        </div>
      )}

      <details className="foot">
        <summary>Sources et limites</summary>
        <ul className="note-list">
          {SOURCE_KEYS.map((k) => (
            <li key={k}>
              <a href={SOURCES[k].url} target="_blank" rel="noreferrer">{SOURCES[k].label}</a> : {SOURCES[k].description}
            </li>
          ))}
          <li>Les montants additionnent des choses différentes : une subvention n'est qu'une part du coût d'un projet, et un marché donne le montant prévu, parfois un plafond pour plusieurs années.</li>
          <li>Les dotations de l'État aux communes (DETR, DSIL) ne sont pas publiées en données ouvertes au niveau national.</li>
        </ul>
      </details>
    </aside>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg className={"chev" + (open ? " open" : "")} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
